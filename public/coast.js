// Two linear sweeps give a continuous shallow-water band around the imported
// island and offshore ridges. Approximate distance is in half-texel units.
export function coast(grid,tiles,step){
 const n=1600,out=new Uint8Array(n*n);
 for(let row=0;row<800;row++){
  for(let col=0;col<600;col++){
   if(grid[row*2400+col*2]>8)out[(row+400)*n+col+475]=255
  }
 }
 for(const tile of tiles){
  const {x,z,nx,nz,data}=tile,stride=nx*2+1;
  const width=Math.ceil(nx*step/20),depth=Math.ceil(nz*step/20);
  for(let j=-depth+1;j<depth;j++)for(let i=-width+1;i<width;i++){
   const u=i*20/step+nx,v=j*20/step+nz,k=Math.floor(v)*stride+Math.floor(u);
   const a=u%1,b=v%1;
   const height=a+b<=1?data[k]*(1-a-b)+data[k+1]*a+data[k+stride]*b:
    data[k+stride+1]*(a+b-1)+data[k+stride]*(1-a)+data[k+1]*(1-b);
   if(height> -17)out[(Math.round(z/20)+j+1100)*n+Math.round(x/20)+i+800]=255
  }
 }
 const end=out.length-n-2;
 for(let i=n+1;i<=end;i++){
  if(out[i]<255)out[i]=Math.max(out[i],out[i-1]-19,out[i-n]-19,out[i-n-1]-27,out[i-n+1]-27)
 }
 for(let i=end;i>n;i--){
  if(out[i]<255)out[i]=Math.max(out[i],out[i+1]-19,out[i+n]-19,out[i+n-1]-27,out[i+n+1]-27)
 }
 return out
}
