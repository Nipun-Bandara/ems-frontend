import LetterDetail from "./detail";

export default async function LetterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LetterDetail id={id} />;
}
