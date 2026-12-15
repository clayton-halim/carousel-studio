import { describe, expect, it, vi } from 'vitest';
import { renderProject, encodeCanvas } from '../../src/render/canvas';
import type { Project } from '../../src/model/types';

const project: Project = { id:'p', name:'Test', createdAt:'', updatedAt:'', aspect:'4:5', slideCount:2, background:'#123456', assets:{ a:{id:'a',filename:'a.png',width:200,height:100,hasAlpha:true,mimeType:'image/png',dataUrl:'data:image/png;base64,AA=='} }, layers:[{id:'l',assetId:'a',cx:1100,cy:300,width:200,rotation:90,frameEnabled:true,shadowEnabled:false,frameWidth:6}] };
describe('canvas export', () => {
  it('paints background and layers in local coordinates with isolated slide translation', () => {
    const calls: string[] = [];
    const ctx = { fillStyle:'', fillRect:vi.fn(()=>calls.push('fill')), getImageData:vi.fn(), save:vi.fn(()=>calls.push('save')), restore:vi.fn(()=>calls.push('restore')), translate:vi.fn(), transform:vi.fn(), drawImage:vi.fn(()=>calls.push('image')) };
    const canvas = { width:0,height:0,getContext:()=>ctx } as unknown as HTMLCanvasElement;
    const image = {} as HTMLImageElement;
    renderProject(canvas, project, new Map([['a',image]]), 1);
    expect([canvas.width,canvas.height]).toEqual([1080,1350]);
    expect(ctx.translate).toHaveBeenCalledWith(-1080,0);
    expect(ctx.transform.mock.calls[0][1]).toBeCloseTo(1);
    expect(calls).toEqual(['fill','save','fill','image','restore']);
    expect(ctx.getImageData).toHaveBeenCalledWith(1079,1349,1,1);
    renderProject(canvas, {...project, layers: [{...project.layers[0], crop: {x:.25,y:0,width:.5,height:1}}]}, new Map([['a',image]]), 0);
    expect(ctx.drawImage).toHaveBeenLastCalledWith(image,50,0,100,100,-100,-100,200,200);
    renderProject(canvas, {...project,aspect:'1:1'}, new Map([['a',image]]), null);
    expect([canvas.width,canvas.height]).toEqual([2160,1080]);
  });
  it('rejects missing images and restores context', () => {
    const ctx = {fillStyle:'',fillRect:vi.fn(),getImageData:vi.fn(),save:vi.fn(),restore:vi.fn(),translate:vi.fn(),transform:vi.fn(),drawImage:vi.fn()};
    expect(()=>renderProject({getContext:()=>ctx} as unknown as HTMLCanvasElement,project,new Map(),0)).toThrow('Missing image');
  });
  it('rejects a failed encoder', async () => {
    const canvas = {toBlob:(callback: BlobCallback)=>callback(null)} as HTMLCanvasElement;
    await expect(encodeCanvas(canvas,'png')).rejects.toThrow('encoding failed');
  });
});
