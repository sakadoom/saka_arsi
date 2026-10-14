import express, { type ErrorRequestHandler, type Express } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { analysisRouter } from './routes/analysis.js';
import { assignmentsRouter } from './routes/assignments.js';
import { authRouter } from './routes/auth.js';
import { calendarRouter } from './routes/calendar.js';
import { dependenciesRouter } from './routes/dependencies.js';
import { projectsRouter } from './routes/projects.js';
import { resourcesRouter } from './routes/resources.js';
import { tasksRouter } from './routes/tasks.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';

export function createApp(): Express {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/projects', projectsRouter);
  app.use('/api', tasksRouter);
  app.use('/api', dependenciesRouter);
  app.use('/api', resourcesRouter);
  app.use('/api', assignmentsRouter);
  app.use('/api', calendarRouter);
  app.use('/api', analysisRouter);

  app.use(notFoundHandler);
  app.use(errorHandler as ErrorRequestHandler);

  return app;
}
