import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import crypto from "crypto";
import { 
  INITIAL_STUDENTS, 
  INITIAL_TEACHERS, 
  INITIAL_REPORTS, 
  INITIAL_SCHOOL_SETTINGS 
} from "./src/data/mockData";

const PORT = 3000;
const DATA_DIR = path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "school_database.json");
const SERVER_INSTANCE_ID = crypto.randomUUID ? crypto.randomUUID() : `srv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

interface SchoolDatabase {
  version: number;
  lastUpdated: string;
  updatedByDevice?: string;
  instanceId?: string;
  students: any[];
  teachers: any[];
  reports: Record<string, any>;
  settings: any;
  attendance?: Record<string, Record<string, "H" | "S" | "I" | "A">>;
  attendanceNotes?: Record<string, string>;
}

// Connected SSE clients for instant real-time cross-device updates
const sseClients = new Set<express.Response>();

function broadcastSyncUpdate(db: SchoolDatabase) {
  const payload = JSON.stringify({
    version: db.version,
    lastUpdated: db.lastUpdated,
    updatedByDevice: db.updatedByDevice || "unknown",
    instanceId: db.instanceId || SERVER_INSTANCE_ID,
    studentsCount: db.students?.length || 0,
    reportsCount: Object.keys(db.reports || {}).length,
    isInitialSeed: db.version === 1 && db.updatedByDevice === "Server Initializer",
  });
  for (const client of sseClients) {
    try {
      client.write(`event: sync\ndata: ${payload}\n\n`);
    } catch {
      sseClients.delete(client);
    }
  }
}

// In-memory cache for ultra-fast response
let dbCache: SchoolDatabase | null = null;

// Initialize or load database from persistent file
function getDatabase(): SchoolDatabase {
  if (dbCache) return dbCache;

  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    if (fs.existsSync(DB_FILE)) {
      const fileData = fs.readFileSync(DB_FILE, "utf-8");
      const parsed = JSON.parse(fileData);
      if (parsed && parsed.students && parsed.reports) {
        const count9C = parsed.students.filter((s: any) => s.className === '9C').length;
        const first9C = parsed.students.find((s: any) => s.className === '9C');
        const needsUpdate = !first9C || first9C.name !== 'Ahmad Zuhal' || count9C < 20 || parsed.students.length < 168;

        if (!parsed.instanceId) {
          parsed.instanceId = SERVER_INSTANCE_ID;
        }
        if (!parsed.attendance) parsed.attendance = {};
        if (!parsed.attendanceNotes) parsed.attendanceNotes = {};

        if (needsUpdate) {
          // Merge missing students and update 9C with official names and NISN
          const non9C = parsed.students.filter((s: any) => s.className !== '9C');
          const students9C = INITIAL_STUDENTS.filter((s) => s.className === '9C');
          parsed.students = [...non9C, ...students9C];
          parsed.reports = { ...INITIAL_REPORTS, ...parsed.reports };
          students9C.forEach((s) => {
            if (parsed.reports[s.id]) {
              parsed.reports[s.id].student = s;
            }
          });
          parsed.version = (parsed.version || 1) + 1;
          parsed.lastUpdated = new Date().toISOString();
          parsed.updatedByDevice = "System Sync (Rombel 9C Official Names Update)";
          saveDatabaseToFile(parsed);
        }
        dbCache = parsed;
        return dbCache!;
      }
    }
  } catch (err) {
    console.error("Error reading database file, initializing default:", err);
  }

  // Seed default database
  dbCache = {
    version: 1,
    lastUpdated: new Date().toISOString(),
    updatedByDevice: "Server Initializer",
    instanceId: SERVER_INSTANCE_ID,
    students: INITIAL_STUDENTS,
    teachers: INITIAL_TEACHERS,
    reports: INITIAL_REPORTS,
    settings: INITIAL_SCHOOL_SETTINGS,
    attendance: {},
    attendanceNotes: {},
  };

  saveDatabaseToFile(dbCache);
  return dbCache;
}

function saveDatabaseToFile(data: SchoolDatabase) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), "utf-8");
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    console.error("Error saving database file:", err);
  }
}

async function startServer() {
  const app = express();

  // Large payload limit for batch report sync
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ extended: true, limit: "50mb" }));

  // CORS + strict anti-cache headers on all API routes (critical for iPad/iOS Safari)
  app.use("/api", (req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    res.setHeader("Surrogate-Control", "no-store");
    if (req.method === "OPTIONS") {
      return res.sendStatus(200);
    }
    next();
  });

  // Health check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", instanceId: SERVER_INSTANCE_ID, timestamp: new Date().toISOString() });
  });

  // Server-Sent Events (SSE) stream for instant real-time cross-device sync
  app.get("/api/sync/stream", (req, res) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    const db = getDatabase();
    res.write(
      `event: sync\ndata: ${JSON.stringify({
        version: db.version,
        lastUpdated: db.lastUpdated,
        updatedByDevice: db.updatedByDevice || "unknown",
        instanceId: db.instanceId || SERVER_INSTANCE_ID,
        studentsCount: db.students?.length || 0,
        reportsCount: Object.keys(db.reports || {}).length,
        isInitialSeed: db.version === 1 && db.updatedByDevice === "Server Initializer",
      })}\n\n`
    );

    sseClients.add(res);

    const keepAlive = setInterval(() => {
      try {
        res.write(": ping\n\n");
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 20000);

    req.on("close", () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  // Lightweight status check for multi-device polling
  app.get("/api/sync/status", (req, res) => {
    try {
      const db = getDatabase();
      res.json({
        version: db.version,
        lastUpdated: db.lastUpdated,
        updatedByDevice: db.updatedByDevice || "unknown",
        instanceId: db.instanceId || SERVER_INSTANCE_ID,
        studentsCount: db.students?.length || 0,
        reportsCount: Object.keys(db.reports || {}).length,
        isInitialSeed: db.version === 1 && db.updatedByDevice === "Server Initializer",
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Full database fetch (called when HP / iPad / Laptop opens or when version changes)
  app.get("/api/sync", (req, res) => {
    try {
      const db = getDatabase();
      res.json({
        success: true,
        version: db.version,
        lastUpdated: db.lastUpdated,
        updatedByDevice: db.updatedByDevice || "unknown",
        instanceId: db.instanceId || SERVER_INSTANCE_ID,
        isInitialSeed: db.version === 1 && db.updatedByDevice === "Server Initializer",
        students: db.students,
        teachers: db.teachers,
        reports: db.reports,
        settings: db.settings,
        attendance: db.attendance || {},
        attendanceNotes: db.attendanceNotes || {},
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Full sync update (save all state or imported data)
  app.post("/api/sync", (req, res) => {
    try {
      const db = getDatabase();
      const { students, teachers, reports, settings, attendance, attendanceNotes, deviceName } = req.body;

      if (students) db.students = students;
      if (teachers) db.teachers = teachers;
      if (reports) db.reports = reports;
      if (settings) db.settings = settings;
      if (attendance) db.attendance = { ...(db.attendance || {}), ...attendance };
      if (attendanceNotes) db.attendanceNotes = { ...(db.attendanceNotes || {}), ...attendanceNotes };

      db.version = (db.version || 1) + 1;
      db.lastUpdated = new Date().toISOString();
      db.instanceId = db.instanceId || SERVER_INSTANCE_ID;
      if (deviceName) db.updatedByDevice = deviceName;

      saveDatabaseToFile(db);
      broadcastSyncUpdate(db);

      res.json({
        success: true,
        version: db.version,
        lastUpdated: db.lastUpdated,
        instanceId: db.instanceId,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Single student report update (modal grade input, etc.)
  app.post("/api/sync/report", (req, res) => {
    try {
      const { studentId, report, deviceName } = req.body;
      if (!studentId || !report) {
        return res.status(400).json({ error: "Missing studentId or report" });
      }

      const db = getDatabase();
      if (!db.reports) db.reports = {};
      db.reports[studentId] = report;

      db.version = (db.version || 1) + 1;
      db.lastUpdated = new Date().toISOString();
      db.instanceId = db.instanceId || SERVER_INSTANCE_ID;
      if (deviceName) db.updatedByDevice = deviceName;

      saveDatabaseToFile(db);
      broadcastSyncUpdate(db);

      res.json({
        success: true,
        version: db.version,
        lastUpdated: db.lastUpdated,
        instanceId: db.instanceId,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Batch reports update (Pengolahan Nilai Excel matrix save)
  app.post("/api/sync/reports-batch", (req, res) => {
    try {
      const { reports, deviceName } = req.body;
      if (!reports || typeof reports !== "object") {
        return res.status(400).json({ error: "Missing or invalid reports object" });
      }

      const db = getDatabase();
      if (!db.reports) db.reports = {};

      Object.assign(db.reports, reports);

      db.version = (db.version || 1) + 1;
      db.lastUpdated = new Date().toISOString();
      db.instanceId = db.instanceId || SERVER_INSTANCE_ID;
      if (deviceName) db.updatedByDevice = deviceName;

      saveDatabaseToFile(db);
      broadcastSyncUpdate(db);

      res.json({
        success: true,
        version: db.version,
        lastUpdated: db.lastUpdated,
        instanceId: db.instanceId,
        updatedCount: Object.keys(reports).length,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Attendance & daily notes sync (Absen Harian & Catatan Guru)
  app.post("/api/sync/attendance", (req, res) => {
    try {
      const { dateKey, attendanceMap, notesMap, deviceName } = req.body;
      const db = getDatabase();
      if (!db.attendance) db.attendance = {};
      if (!db.attendanceNotes) db.attendanceNotes = {};

      if (dateKey && attendanceMap && typeof attendanceMap === "object") {
        db.attendance[dateKey] = {
          ...(db.attendance[dateKey] || {}),
          ...attendanceMap,
        };
      }
      if (notesMap && typeof notesMap === "object") {
        db.attendanceNotes = {
          ...db.attendanceNotes,
          ...notesMap,
        };
      }

      db.version = (db.version || 1) + 1;
      db.lastUpdated = new Date().toISOString();
      db.instanceId = db.instanceId || SERVER_INSTANCE_ID;
      if (deviceName) db.updatedByDevice = deviceName;

      saveDatabaseToFile(db);
      broadcastSyncUpdate(db);

      res.json({
        success: true,
        version: db.version,
        lastUpdated: db.lastUpdated,
        instanceId: db.instanceId,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Reset database back to default seed
  app.post("/api/sync/reset", (req, res) => {
    try {
      dbCache = {
        version: (dbCache?.version || 1) + 1,
        lastUpdated: new Date().toISOString(),
        updatedByDevice: "Admin Reset",
        instanceId: SERVER_INSTANCE_ID,
        students: INITIAL_STUDENTS,
        teachers: INITIAL_TEACHERS,
        reports: INITIAL_REPORTS,
        settings: INITIAL_SCHOOL_SETTINGS,
        attendance: {},
        attendanceNotes: {},
      };

      saveDatabaseToFile(dbCache);
      broadcastSyncUpdate(dbCache);

      res.json({
        success: true,
        version: dbCache.version,
        lastUpdated: dbCache.lastUpdated,
        instanceId: dbCache.instanceId,
        message: "Database berhasil direset ke data awal",
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Vite development middleware or static production handler
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`SIA Tahsin & Tahfiz Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
