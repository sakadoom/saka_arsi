import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildSeedFixture } from '../../test/fixtures';
import { TaskDialog } from './TaskDialog';

function renderDialog(overrides: Partial<Parameters<typeof TaskDialog>[0]> = {}) {
  const fixture = buildSeedFixture();
  const onSaved = vi.fn();
  const onClose = vi.fn();

  render(
    <TaskDialog
      open
      onClose={onClose}
      projectId={fixture.project.id}
      task={null}
      tasks={fixture.tasks}
      dependencies={fixture.dependencies}
      resources={fixture.resources}
      assignments={[]}
      onSaved={onSaved}
      {...overrides}
    />,
  );

  return { fixture, onSaved, onClose };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('TaskDialog', () => {
  it('menampilkan pesan validasi saat nama tugas kosong', async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.click(screen.getByRole('button', { name: 'Simpan' }));

    expect(await screen.findByText('Nama tugas wajib diisi.')).toBeInTheDocument();
  });

  it('menolak durasi kurang dari 1 hari kerja', async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.type(screen.getByLabelText('Nama tugas'), 'Tugas uji');
    const duration = screen.getByLabelText('Durasi (hari kerja)');
    await user.clear(duration);
    await user.type(duration, '0');
    await user.click(screen.getByRole('button', { name: 'Simpan' }));

    expect(await screen.findByText('Durasi minimal 1 hari kerja.')).toBeInTheDocument();
  });

  it('mengirim data valid ke API saat membuat tugas baru', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      text: async () => JSON.stringify({ tasks: [], taskId: 'task-baru' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const { fixture, onSaved } = renderDialog();

    await user.type(screen.getByLabelText('Nama tugas'), 'Tugas baru dari dialog');
    await user.click(screen.getByRole('button', { name: 'Simpan' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [url, request] = fetchMock.mock.calls[0];
    expect(String(url)).toBe(`/api/projects/${fixture.project.id}/tasks`);
    expect(request.method).toBe('POST');
    const body = JSON.parse(String(request.body));
    expect(body).toMatchObject({ name: 'Tugas baru dari dialog', durationDays: 1, priority: 'MEDIUM' });

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
  });

  it('menolak estimasi pesimistis yang lebih kecil dari optimistis', async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.type(screen.getByLabelText('Nama tugas'), 'Tugas estimasi');
    await user.type(screen.getByLabelText('Estimasi optimistis'), '10');
    await user.type(screen.getByLabelText('Estimasi pesimistis'), '4');
    await user.click(screen.getByRole('button', { name: 'Simpan' }));

    expect(
      await screen.findByText('Estimasi pesimistis tidak boleh lebih kecil dari optimistis.'),
    ).toBeInTheDocument();
  });

  it('membuat kolom otomatis read-only pada tugas induk', () => {
    renderDialog({ task: fixtureTask('g1') });

    expect(screen.getByLabelText('Durasi (hari kerja)')).toBeDisabled();
    expect(screen.getByLabelText('Mulai paling awal')).toBeDisabled();
    expect(screen.getByLabelText('Progres (%)')).toBeDisabled();
    expect(screen.getByText(/dihitung otomatis dari anak-anaknya/i)).toBeInTheDocument();
  });
});

function fixtureTask(key: string) {
  const fixture = buildSeedFixture();
  const task = fixture.tasks.find((item) => item.id === fixture.idByKey[key]);
  if (!task) throw new Error(`Tugas ${key} tidak ditemukan pada fixture.`);
  return task;
}
