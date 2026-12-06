declare global {
  namespace Express {
    interface Request {
      /** Definido por requireAuth. */
      userId?: string;
    }
  }
}

export {};
