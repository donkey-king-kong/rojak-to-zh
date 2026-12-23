/** The deployed version, fixed at build time like the one in the page (ADR-0015). */
export async function GET() {
  return Response.json({ version: process.env.APP_VERSION || null });
}
