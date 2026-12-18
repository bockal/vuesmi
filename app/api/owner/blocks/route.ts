import { and, eq, sql } from "drizzle-orm";
import { getDb } from "../../../../db";
import { dateBlocks } from "../../../../db/schema";
import { getAuthorizedOwner } from "../../../owner-auth";

export async function GET(){if(!await getAuthorizedOwner())return Response.json({error:"Unauthorized"},{status:401});const blocks=await getDb().select().from(dateBlocks);return Response.json({blocks});}
export async function POST(request:Request){
  if(!await getAuthorizedOwner())return Response.json({error:"Unauthorized"},{status:401});
  const p=await request.json() as {start?:string;end?:string;label?:string;action?:string;id?:number};
  if(p.action==="remove"){
    const id=Number(p.id);
    if(!Number.isInteger(id)||id<1)return Response.json({error:"Invalid block"},{status:400});
    await getDb().delete(dateBlocks).where(eq(dateBlocks.id,id));
    return Response.json({ok:true});
  }
  if(!p.start||!p.end||p.end<=p.start)return Response.json({error:"Choose a valid start and end date."},{status:400});
  const db=getDb();
  const label=p.label?.trim()||"Owner blocked";
  const match=and(eq(dateBlocks.startDate,p.start),eq(dateBlocks.endDate,p.end),eq(dateBlocks.label,label));
  // One SQLite write statement protects concurrent retries without changing legacy rows.
  const [block]=await db.all<typeof dateBlocks.$inferSelect>(sql`
    INSERT INTO ${dateBlocks} (start_date, end_date, label)
    SELECT ${p.start}, ${p.end}, ${label}
    WHERE NOT EXISTS (SELECT 1 FROM ${dateBlocks} WHERE ${match})
    RETURNING id, start_date AS startDate, end_date AS endDate, label, created_at AS createdAt
  `);
  if(block)return Response.json({block},{status:201});
  const [existing]=await db.select().from(dateBlocks).where(match).limit(1);
  if(!existing)return Response.json({error:"Block changed. Please try again."},{status:409});
  return Response.json({block:existing,existing:true});
}
export async function DELETE(request:Request){if(!await getAuthorizedOwner())return Response.json({error:"Unauthorized"},{status:401});const id=Number(new URL(request.url).searchParams.get("id"));if(!Number.isInteger(id))return Response.json({error:"Invalid block"},{status:400});await getDb().delete(dateBlocks).where(eq(dateBlocks.id,id));return Response.json({ok:true});}
