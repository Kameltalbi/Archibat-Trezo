"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Save } from "lucide-react";
import { PageHeader } from "@/components/page-header";

function NouveauClientForm(){const router=useRouter();const searchParams=useSearchParams();const returnTo=searchParams.get("retour")||"/clients";const [error,setError]=useState("");async function submit(event:React.FormEvent<HTMLFormElement>){event.preventDefault();setError("");const form=new FormData(event.currentTarget);const response=await fetch("/api/v1/clients",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:form.get("name"),taxId:form.get("taxId")||null,email:form.get("email")||null,phone:form.get("phone")||null})});if(!response.ok){setError((await response.json()).error??"Impossible d’enregistrer le client.");return;}router.push(returnTo)}return <><PageHeader title="Nouveau client" description="Ajouter un client au référentiel" action={<Link href={returnTo} className="flex h-9 items-center gap-2 rounded-md border border-[#E2E8F0] bg-white px-3 text-[13px]"><ArrowLeft size={16}/> Retour</Link>}/><form onSubmit={submit} className="max-w-[820px] rounded-md border border-[#E2E8F0] bg-white p-5"><div className="grid grid-cols-1 gap-4 sm:grid-cols-2"><label className="text-[13px] font-medium sm:col-span-2">Raison sociale ou nom du client<input name="name" required className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3"/></label><label className="text-[13px] font-medium">Matricule fiscal<input name="taxId" className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3"/></label><label className="text-[13px] font-medium">Email<input name="email" type="email" className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3"/></label><label className="text-[13px] font-medium">Téléphone<input name="phone" className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3"/></label></div>{error&&<p className="mt-4 text-[13px] text-[#DC3545]">{error}</p>}<div className="mt-5 flex justify-end gap-2"><Link href={returnTo} className="h-10 rounded-md border border-[#E2E8F0] px-4 py-2 text-[13px]">Annuler</Link><button className="flex h-10 items-center gap-2 rounded-md bg-[#059669] px-4 text-[13px] font-medium text-white"><Save size={16}/> Enregistrer</button></div></form></>}

export default function NouveauClientPage(){
  return <Suspense fallback={<div className="h-40 rounded-md border border-[#E2E8F0] bg-white" />}><NouveauClientForm /></Suspense>;
}
