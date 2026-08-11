// Adapter placeholder — validate with Zod, call the module service, serialize.
// Implemented in a later phase (see Spec/init-prompt.md).
export async function DELETE(): Promise<Response> {
  return Response.json({ error: 'not_implemented' }, { status: 501 });
}
