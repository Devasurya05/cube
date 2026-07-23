export class InvalidAlgError extends Error {
  constructor(token: string, reason: string) {
    super(`Invalid algorithm token "${token}": ${reason}`);
    this.name = 'InvalidAlgError';
  }
}

export class InvalidStateError extends Error {
  constructor(reason: string) {
    super(`Invalid cube state: ${reason}`);
    this.name = 'InvalidStateError';
  }
}
