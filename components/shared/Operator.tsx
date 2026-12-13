import { CONTACT_EMAIL } from "@/lib/site";

export function Operator() {
  return (
    <p>
      Akhilesh Kumar, an individual trading as Krillo, operates this service from India.
      Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
    </p>
  );
}
