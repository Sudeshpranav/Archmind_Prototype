import 'dotenv/config';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BACKEND_DIR = path.resolve(__dirname, 'backend');
const WORKER_SCRIPT = path.resolve(BACKEND_DIR, 'inference_worker.py');
const SAMPLE_SCRIPT = path.resolve(BACKEND_DIR, 'sample_models.py');
const PYTHON_BIN = process.env.PYTHON_BIN || 'python3';
const ALLOWED_SAMPLE_IDS = new Set(['courtyard_villa', 'midrise_tower', 'stepped_pavilion']);
const ALLOWED_UNITS = new Set(['auto', 'm', 'cm', 'mm', 'ft']);
const ALLOWED_SOILS = new Set(['weak', 'moderate', 'strong']);
const ALLOWED_GRADES = new Set(['M20', 'M25', 'M30']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024, // 25 MB cap
    files: 1,
  },
});

function runPythonWorker<T>(mode: 'status' | 'analyze' | 'predict', payload: Record<string, unknown> = {}): Promise<T> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      PYTHON_BIN,
      [WORKER_SCRIPT, mode],
      {
        cwd: BACKEND_DIR,
        timeout: 15_000,
        maxBuffer: 10 * 1024 * 1024,
        env: {
          ...process.env,
          PYTHONUNBUFFERED: '1',
        },
      },
      (error, stdout, stderr) => {
        if (error) {
          const detail = stderr?.trim() || error.message;
          reject(new Error(`Python backend execution failed: ${detail}`));
          return;
        }
        try {
          const parsed = JSON.parse(stdout) as { ok: boolean; data?: T; error?: string };
          if (!parsed.ok) {
            reject(new Error(parsed.error || 'Unknown backend error'));
            return;
          }
          resolve(parsed.data as T);
        } catch {
          reject(new Error('Invalid JSON response received from Python backend.'));
        }
      },
    );

    if (child.stdin) {
      child.stdin.write(JSON.stringify(payload));
      child.stdin.end();
    }
  });
}

function generateSampleStlBuffer(sampleId: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    execFile(
      PYTHON_BIN,
      [SAMPLE_SCRIPT, sampleId],
      {
        cwd: BACKEND_DIR,
        timeout: 10_000,
        maxBuffer: 10 * 1024 * 1024,
        encoding: 'buffer',
      },
      (error, stdout, stderr) => {
        if (error) {
          reject(new Error(stderr?.toString('utf8').trim() || error.message));
          return;
        }
        resolve(Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout));
      },
    );
  });
}

async function createTempStlFile(buffer: Buffer): Promise<string> {
  const safeName = `archmind-${crypto.randomUUID()}.stl`;
  const tempPath = path.resolve(os.tmpdir(), safeName);
  const tmpBase = path.resolve(os.tmpdir());
  if (!tempPath.startsWith(tmpBase + path.sep)) {
    throw new Error('Invalid temporary storage path.');
  }
  await fs.writeFile(tempPath, buffer);
  return tempPath;
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // System status & backend capabilities
  app.get('/api/system-status', async (_req: Request, res: Response) => {
    try {
      const status = await runPythonWorker<Record<string, unknown>>('status');
      res.json({ ok: true, ...status });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to query Python backend status.',
      });
    }
  });

  // Stream genuine server-generated binary STL architectural samples
  app.get('/api/sample-stl/:id', async (req: Request, res: Response) => {
    const sampleId = String(req.params.id || '').trim();
    if (!ALLOWED_SAMPLE_IDS.has(sampleId)) {
      res.status(404).json({ ok: false, error: `Unknown sample architectural model: ${sampleId}` });
      return;
    }

    try {
      const stlBytes = await generateSampleStlBuffer(sampleId);
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="archmind_${sampleId}.stl"`);
      res.setHeader('Cache-Control', 'no-store');
      res.send(stlBytes);
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to generate sample STL file.',
      });
    }
  });

  // Analyze uploaded STL file via Python backend
  app.post('/api/analyze-stl', upload.single('file'), async (req: Request, res: Response) => {
    const unitScale = String(req.body?.unit_scale || 'auto').trim().toLowerCase();
    if (!ALLOWED_UNITS.has(unitScale)) {
      res.status(400).json({ ok: false, error: 'Unsupported unit scale. Expected auto, m, cm, mm, or ft.' });
      return;
    }

    const sampleId = typeof req.body?.sample_id === 'string' ? req.body.sample_id.trim() : '';
    let stlBuffer: Buffer | null = null;
    let sourceFilename = '';

    if (req.file) {
      const originalName = path.basename(req.file.originalname || 'upload.stl');
      if (!originalName.toLowerCase().endsWith('.stl')) {
        res.status(400).json({
          ok: false,
          error: 'Invalid file type. Please upload a valid .stl 3D building geometry file.',
        });
        return;
      }
      if (!req.file.buffer || req.file.buffer.length < 15) {
        res.status(400).json({
          ok: false,
          error: 'Uploaded STL file is empty or truncated.',
        });
        return;
      }
      stlBuffer = req.file.buffer;
      sourceFilename = originalName;
    } else if (sampleId && ALLOWED_SAMPLE_IDS.has(sampleId)) {
      try {
        stlBuffer = await generateSampleStlBuffer(sampleId);
        sourceFilename = `archmind_${sampleId}.stl`;
      } catch (err) {
        res.status(500).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to load sample STL mesh.',
        });
        return;
      }
    } else {
      res.status(400).json({
        ok: false,
        error: 'No STL file provided. Upload a .stl file or choose a sample architectural model.',
      });
      return;
    }

    let tempPath: string | null = null;
    try {
      tempPath = await createTempStlFile(stlBuffer);
      const geometry = await runPythonWorker<Record<string, unknown>>('analyze', {
        file_path: tempPath,
        unit_scale: unitScale,
      });

      res.json({
        ok: true,
        filename: sourceFilename,
        file_size_bytes: stlBuffer.length,
        geometry,
      });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to parse STL geometry.',
      });
    } finally {
      if (tempPath) {
        await fs.unlink(tempPath).catch(() => undefined);
      }
    }
  });

  // Execute Python structural material prediction & SHAP explainability
  app.post('/api/predict', async (req: Request, res: Response) => {
    const body = req.body ?? {};

    const footprintArea = Number(body.footprint_area_m2);
    const floors = Math.round(Number(body.floors));
    const buildingHeight = Number(body.building_height_m);
    const meshVolume = Number(body.mesh_volume_m3);
    const exteriorWallArea = Number(body.exterior_wall_area_m2 ?? 0);
    const foundationDepth = Number(body.foundation_depth_m);
    const wallThickness = Number(body.wall_thickness_mm);
    const soilStability = String(body.soil_stability ?? 'moderate').toLowerCase().trim();
    const openingsRatio = Number(body.openings_ratio ?? 0.2);
    const concreteGrade = String(body.concrete_grade ?? 'M25').toUpperCase().trim();

    if (!Number.isFinite(footprintArea) || footprintArea < 10 || footprintArea > 100_000) {
      res.status(400).json({ ok: false, error: 'Footprint area must be between 10 and 100,000 m².' });
      return;
    }
    if (!Number.isFinite(floors) || floors < 1 || floors > 60) {
      res.status(400).json({ ok: false, error: 'Floor count must be an integer between 1 and 60.' });
      return;
    }
    if (!Number.isFinite(buildingHeight) || buildingHeight < 2 || buildingHeight > 300) {
      res.status(400).json({ ok: false, error: 'Building height must be between 2 m and 300 m.' });
      return;
    }
    if (!Number.isFinite(meshVolume) || meshVolume < 10) {
      res.status(400).json({ ok: false, error: 'Mesh volume must be a valid positive number (≥ 10 m³).' });
      return;
    }
    if (!Number.isFinite(foundationDepth) || foundationDepth < 0.5 || foundationDepth > 12) {
      res.status(400).json({ ok: false, error: 'Foundation depth must be between 0.5 m and 12.0 m.' });
      return;
    }
    if (!Number.isFinite(wallThickness) || wallThickness < 75 || wallThickness > 450) {
      res.status(400).json({ ok: false, error: 'Wall thickness must be between 75 mm and 450 mm.' });
      return;
    }
    if (!ALLOWED_SOILS.has(soilStability)) {
      res.status(400).json({ ok: false, error: 'Soil stability must be weak, moderate, or strong.' });
      return;
    }
    if (!Number.isFinite(openingsRatio) || openingsRatio < 0.05 || openingsRatio > 0.45) {
      res.status(400).json({ ok: false, error: 'Openings ratio must be between 5% and 45%.' });
      return;
    }
    if (!ALLOWED_GRADES.has(concreteGrade)) {
      res.status(400).json({ ok: false, error: 'Concrete grade must be M20, M25, or M30.' });
      return;
    }

    try {
      const prediction = await runPythonWorker<Record<string, unknown>>('predict', {
        footprint_area_m2: footprintArea,
        floors,
        building_height_m: buildingHeight,
        mesh_volume_m3: meshVolume,
        exterior_wall_area_m2: Number.isFinite(exteriorWallArea) && exteriorWallArea >= 0 ? exteriorWallArea : 0,
        foundation_depth_m: foundationDepth,
        wall_thickness_mm: wallThickness,
        soil_stability: soilStability,
        openings_ratio: openingsRatio,
        concrete_grade: concreteGrade,
      });

      res.json({
        ok: true,
        timestamp: new Date().toISOString(),
        ...prediction,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Prediction inference failed on backend.',
      });
    }
  });

  // Multer & API error handler
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json({ ok: false, error: 'STL file exceeds the 25 MB upload limit.' });
        return;
      }
      res.status(400).json({ ok: false, error: `File upload error: ${err.message}` });
      return;
    }
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ ok: false, error: 'Invalid JSON request body.' });
      return;
    }
    next(err);
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ ok: false, error: 'API endpoint not found.' });
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`ArchMind AI server listening on http://0.0.0.0:${port}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start ArchMind AI server:', err);
  process.exit(1);
});
