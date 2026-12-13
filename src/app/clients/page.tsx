"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { useCan } from "@/lib/use-access";
import { Section } from "@/components/ui";

type Client={id:string;name:string;taxId?:string|null;email?:string|null;phone?:string|null;active:boolean};

export default function ClientsPage(){const canWrite=useCan("clients:write");const [clients,setClients]=useState<Client[]>([]);useEffect(()=>{void fetch("/api/v1/clients").then((response)=>response.ok?response.json():[]).then(setClients)},[]);return <><PageHeader title="Clients" description="Référentiel des clients de l’organisation" action={canWrite?<Link href="/clients/nouveau" className="flex h-9 items-center gap-2 rounded-md bg-[#059669] px-3 text-[13px] font-medium text-white"><Plus size={16}/> Nouveau client</Link>:undefined}/><Section title="Liste des clients"><div className="grid min-w-[760px] grid-cols-12 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 text-[12px] font-medium text-[#64748B]"><div className="col-span-4">Nom</div><div className="col-span-2">Matricule fiscal</div><div className="col-span-3">Email</div><div className="col-span-2">Téléphone</div><div className="col-span-1">Statut</div></div>{clients.length===0?<div className="flex h-44 items-center justify-center text-[13px] text-[#64748B]">Aucun client enregistré</div>:clients.map((client)=><Link key={client.id} href={`/clients/${client.id}`} className="grid min-w-[760px] grid-cols-12 border-b border-[#E2E8F0] px-5 py-3 text-[13px] text-[#1E293B] hover:bg-[#F8FAFC]"><div className="col-span-4 font-medium">{client.name}</div><div className="col-span-2">{client.taxId||"—"}</div><div className="col-span-3">{client.email||"—"}</div><div className="col-span-2">{client.phone||"—"}</div><div className="col-span-1">{client.active?"Actif":"Inactif"}</div></Link>)}</Section></>}
