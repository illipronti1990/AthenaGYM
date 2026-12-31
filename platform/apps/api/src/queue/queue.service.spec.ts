import { QueueService } from './queue.service';

describe('QueueService without Redis', () => {
  it('degrades quietly when Redis is unreachable', async () => {
    const errors = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const service = new QueueService({ get: () => 'redis://127.0.0.1:1' } as never);
    await new Promise((r) => setTimeout(r, 1500));

    expect(errors).not.toHaveBeenCalled();
    await expect(service.enqueue('emails', 'x', {})).resolves.toEqual({
      ok: false,
      reason: 'redis_disabled',
    });
    await service.onModuleDestroy();
    errors.mockRestore();
  });
});
