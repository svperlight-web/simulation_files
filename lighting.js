import * as T from 'three';

// Three r170's PMREM atlas uses one bilinear lookup per roughness level.
// Resolve the face and local UV once per direction, even between two levels.
// The atlas is single-level, so explicit LOD 0 matches zero gradients.
const source=T.ShaderChunk.cube_uv_reflection_fragment;
const shader=source.slice(0,source.indexOf('float getFace'))+`
vec4 atlasFace(vec3 d){
    vec3 a=abs(d);
    bool x=a.x>a.z && a.x>a.y;
    bool z=a.z>=a.x && a.z>a.y;
    float axis=x?d.x:(z?d.z:d.y);
    float side=axis>0.0?1.0:-1.0;
    vec2 uv=x?vec2(side*d.z,d.y):(z?vec2(-side*d.x,d.y):vec2(-d.x,-side*d.z));
    return vec4(0.5*(uv/abs(axis)+1.0),x?0.0:(z?2.0:1.0),axis>0.0?0.0:1.0);
}
vec3 sampleLevel(sampler2D atlas,vec4 f,float level){
    float size=exp2(max(4.0,level));
    vec2 uv=f.xy*(size-2.0)+1.0+f.zw*size;
    uv.x+=max(4.0-level,0.0)*48.0;
    uv.y+=4.0*(exp2(CUBEUV_MAX_MIP)-size);
    return textureLod(atlas,uv*vec2(CUBEUV_TEXEL_WIDTH,CUBEUV_TEXEL_HEIGHT),0.0).rgb;
}
`+source.slice(source.indexOf('#define cubeUV_r0'),source.indexOf('vec4 textureCubeUV'))+`
vec4 textureCubeUV(sampler2D atlas,vec3 d,float roughness){
    vec4 f=atlasFace(d);
    float mip=clamp(roughnessToMip(roughness),cubeUV_m0,CUBEUV_MAX_MIP);
    float lo=floor(mip);
    #ifdef MATTE_ATLAS
    // Levels -2 through 4 use adjacent 16px tiles in the same atlas row.
    vec2 uv=f.xy*14.0+1.0+f.zw*16.0;
    uv.x+=(4.0-lo)*48.0;
    uv.y+=4.0*(exp2(CUBEUV_MAX_MIP)-16.0);
    vec2 texel=vec2(CUBEUV_TEXEL_WIDTH,CUBEUV_TEXEL_HEIGHT);
    vec3 c=textureLod(atlas,uv*texel,0.0).rgb;
    if(mip>lo)c=mix(c,textureLod(atlas,(uv-vec2(48.0,0.0))*texel,0.0).rgb,mip-lo);
    #else
    vec3 c=sampleLevel(atlas,f,lo);
    if(mip>lo)c=mix(c,sampleLevel(atlas,f,lo+1.0),mip-lo);
    #endif
    return vec4(c,1.0);
}
#endif
`;
function compile(program){
    program.fragmentShader=program.fragmentShader.replace('#include <cube_uv_reflection_fragment>',shader);
}
export function optimizeLighting(root){
    root.traverse(mesh=>{
        if(!mesh.isMesh)return;
        for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
            if(m.isMeshStandardMaterial && m.onBeforeCompile===T.Material.prototype.onBeforeCompile){
                if(!m.roughnessMap && m.roughness>=.4 && !m.isMeshPhysicalMaterial){
                    m.defines={...m.defines,MATTE_ATLAS:1};
                }
                m.onBeforeCompile=compile;
                m.needsUpdate=true;
            }
        }
    });
}
