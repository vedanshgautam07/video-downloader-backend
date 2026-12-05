export class BaseProvider {
  constructor(name) { this.name = name; }
  async inspect(_url) {
    return {
      platform: this.name,
      status: 'setup_required',
      title: null,
      thumbnail: null,
      duration: null,
      playbackUrl: null,
      downloadable: false,
      message: `${this.name} integration requires its official OAuth/API setup and an authorized media object.`
    };
  }
}
