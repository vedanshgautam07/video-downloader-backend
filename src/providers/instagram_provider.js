import { BaseProvider } from './base_provider.js';
export class InstagramProvider extends BaseProvider {
  constructor() { super('instagram'); }
  async inspect(url) {
    // Implement official Instagram Graph API after OAuth and authorized IG media ID lookup.
    // A public permalink is not a universal Graph API media identifier.
    return super.inspect(url);
  }
}
