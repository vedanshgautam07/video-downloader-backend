import { BaseProvider } from './base_provider.js';
export class ThreadsProvider extends BaseProvider {
  constructor() { super('threads'); }
  async inspect(url) {
    // Implement Threads OAuth and lookup for media belonging to an authorized account.
    return super.inspect(url);
  }
}
