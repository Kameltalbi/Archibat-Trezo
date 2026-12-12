import { redirect } from "next/navigation";

export default function RapprochementRedirect() {
  redirect("/tresorerie?onglet=rapprochement");
}
