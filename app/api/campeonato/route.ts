import {connected,rpc,selectedCategory} from '../../lib/torneo-db';
export const dynamic='force-dynamic';
export async function GET(){
  if(!connected)return Response.json({});
  try{
    const {title,mode,active,category}=await rpc<{title:string;mode:string;active:object;category:string}>('panel',{c:await selectedCategory(),vista:'estado'});
    return Response.json({title,mode,category,revision:category+JSON.stringify(active)},{headers:{'Cache-Control':'no-store'}});}
  catch{return Response.json({},{status:503});}
}
