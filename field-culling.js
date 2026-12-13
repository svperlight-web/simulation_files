import * as T from 'three';

// The field CAD groups parts across the whole arena by material. Keep the
// original vertex data and face order, but submit only visible index runs.
// Bounds are built once for each source LOD, in mesh-local coordinates.
export function fieldCulling(field){
    const meshes=[],cache=new WeakMap();
    field.traverse(mesh=>{
        if(mesh.isMesh && mesh.visible && !mesh.castShadow && mesh.geometry.index &&
            !mesh.geometry.groups.length && mesh.geometry.index.count>=3000)meshes.push(mesh);
    });
    const view=new T.Matrix4(),clip=new T.Matrix4(),frustum=new T.Frustum();
    function prepare(g,source){
        const chunks=[],position=g.attributes.position,point=new T.Vector3();
        for(let start=0;start<source.count;start+=48){
            const end=Math.min(start+48,source.count),box=new T.Box3();
            for(let j=start;j<end;j++)box.expandByPoint(point.fromBufferAttribute(position,source.array[j]));
            chunks.push({start,end,box:box.expandByScalar(1e-5),visible:false});
        }
        const output=new T.BufferAttribute(new source.array.constructor(source.count),1);
        output.setUsage(T.DynamicDrawUsage);
        const entry={chunks,output,source,count:0};
        cache.set(source,entry);
        cache.set(output,entry);
        return entry;
    }
    return camera=>{
        camera.updateMatrixWorld();
        view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
        for(const mesh of meshes){
            const g=mesh.geometry;
            const state=cache.get(g.index)??prepare(g,g.index);
            frustum.setFromProjectionMatrix(clip.multiplyMatrices(view,mesh.matrixWorld));
            let dirty=false;
            for(const chunk of state.chunks){
                const visible=frustum.intersectsBox(chunk.box);
                if(visible!==chunk.visible){chunk.visible=visible;dirty=true;}
            }
            if(dirty){
                let count=0;
                for(const {start,end,visible} of state.chunks){
                    if(!visible)continue;
                    state.output.array.set(state.source.array.subarray(start,end),count);
                    count+=end-start;
                }
                state.count=count;
                state.output.needsUpdate=true;
            }
            if(g.index!==state.output)g.setIndex(state.output);
            g.setDrawRange(0,state.count);
        }
    };
}
