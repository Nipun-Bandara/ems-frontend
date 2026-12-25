import LetterReview from "./review";
import { letterReviewAllowed } from "../server";

export default async function LetterReviewPage() {
  if (!(await letterReviewAllowed())) return <p className="p-6" role="alert">Letter review is restricted to HR.</p>;
  return <LetterReview />;
}
