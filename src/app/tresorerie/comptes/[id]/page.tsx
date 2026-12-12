import { redirect } from "next/navigation";

export default function CompteRedirect() {
  redirect("/parametres?section=comptes");
}
