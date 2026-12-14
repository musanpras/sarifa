/** An error whose message is safe to show to the user (Bahasa Indonesia). */
export class AppError extends Error {
  constructor(
    message: string,
    public status = 400,
    public code = "BAD_REQUEST",
    public details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const unauthorized = (msg = "Silakan masuk terlebih dahulu.") => new AppError(msg, 401, "UNAUTHORIZED");
export const forbidden = (msg = "Kamu tidak punya akses untuk tindakan ini.") => new AppError(msg, 403, "FORBIDDEN");
export const notFound = (msg = "Data tidak ditemukan.") => new AppError(msg, 404, "NOT_FOUND");
export const conflict = (msg: string, code = "CONFLICT") => new AppError(msg, 409, code);
export const tooMany = (msg = "Terlalu banyak percobaan. Coba lagi nanti.") => new AppError(msg, 429, "RATE_LIMITED");
