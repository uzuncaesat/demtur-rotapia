// Public kayıt varsayılan olarak kapalı; yalnızca ALLOW_REGISTRATION=true ise açılır.
// Middleware (edge) tarafından da kullanıldığı için bağımlılık içermemeli.
export function isRegistrationOpen(): boolean {
  return process.env.ALLOW_REGISTRATION === "true";
}
