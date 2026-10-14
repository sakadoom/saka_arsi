import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, DEFAULT_PASSWORD, auth, registerUser, resetDatabase } from './helpers.js';

describe('API auth', () => {
  beforeEach(resetDatabase);

  it('GET /api/health menjawab status ok', async () => {
    const response = await request(app).get('/api/health');
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ok');
  });

  it('POST /api/auth/register mendaftarkan pengguna dan mengembalikan token', async () => {
    const response = await request(app).post('/api/auth/register').send({
      name: 'Siti Aminah',
      email: 'siti@example.com',
      password: DEFAULT_PASSWORD,
    });

    expect(response.status).toBe(201);
    expect(typeof response.body.token).toBe('string');
    expect(response.body.user).toMatchObject({ name: 'Siti Aminah', email: 'siti@example.com' });
    expect(response.body.user.passwordHash).toBeUndefined();
  });

  it('menolak email yang sudah terdaftar dengan 409', async () => {
    await registerUser('duplikat@example.com');

    const response = await request(app).post('/api/auth/register').send({
      name: 'Lain',
      email: 'duplikat@example.com',
      password: DEFAULT_PASSWORD,
    });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EMAIL_TAKEN');
    expect(response.body.error.message).toMatch(/sudah terdaftar/i);
  });

  it('menolak password kurang dari 8 karakter dengan 422', async () => {
    const response = await request(app).post('/api/auth/register').send({
      name: 'Singkat',
      email: 'singkat@example.com',
      password: '1234567',
    });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('menolak email dengan format salah', async () => {
    const response = await request(app).post('/api/auth/register').send({
      name: 'Salah',
      email: 'bukan-email',
      password: DEFAULT_PASSWORD,
    });
    expect(response.status).toBe(422);
  });

  it('POST /api/auth/login mengembalikan token untuk kredensial benar', async () => {
    await registerUser('masuk@example.com');

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'masuk@example.com', password: DEFAULT_PASSWORD });

    expect(response.status).toBe(200);
    expect(typeof response.body.token).toBe('string');
    expect(response.body.user.email).toBe('masuk@example.com');
  });

  it('menolak password salah dengan 401', async () => {
    await registerUser('salah@example.com');

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'salah@example.com', password: 'PasswordSalah9' });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
    expect(response.body.error.message).toMatch(/email atau password salah/i);
  });

  it('menolak email yang tidak terdaftar dengan 401', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'tidak-ada@example.com', password: DEFAULT_PASSWORD });
    expect(response.status).toBe(401);
  });

  it('GET /api/auth/me mengembalikan pengguna saat ini', async () => {
    const token = await registerUser('aku@example.com', 'Aku Sendiri');

    const response = await request(app).get('/api/auth/me').set(auth(token));

    expect(response.status).toBe(200);
    expect(response.body.user).toMatchObject({ name: 'Aku Sendiri', email: 'aku@example.com' });
  });

  it('GET /api/auth/me tanpa token mengembalikan 401', async () => {
    const response = await request(app).get('/api/auth/me');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it('GET /api/auth/me dengan token tidak valid mengembalikan 401', async () => {
    const response = await request(app).get('/api/auth/me').set(auth('token-palsu'));
    expect(response.status).toBe(401);
  });

  it('rute tidak dikenal mengembalikan 404 dengan format error baku', async () => {
    const response = await request(app).get('/api/tidak-ada');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });
});
