// Clip the boom in the horizontal plane. Trade lost distance for height so a
// wall or hub cannot sit between the driver's view and the chassis.
export function clearFraction(x,z,dx,dz,hub){
    let reach=1;
    if(dx)reach=Math.min(reach,(Math.sign(dx)*7.98-x)/dx);
    if(dz)reach=Math.min(reach,(Math.sign(dz)*3.82-z)/dz);
    for(const side of [-1,1]){
        const cx=side*hub-x;
        // A slab intersection leaves space for the lip and rear net.
        const tx1=(cx-.87)/(dx||1e-9),tx2=(cx+.87)/(dx||1e-9);
        const tz1=(-.84-z)/(dz||1e-9),tz2=(.84-z)/(dz||1e-9);
        const near=Math.max(Math.min(tx1,tx2),Math.min(tz1,tz2));
        const far=Math.min(Math.max(tx1,tx2),Math.max(tz1,tz2));
        if(near<=far&&far>0)reach=Math.min(reach,near);
    }
    return Math.max(0,reach);
}

export function clearChase(eye,target,robot,hub){
    const dx=eye.x-robot.x,dz=eye.z-robot.z;
    const reach=clearFraction(robot.x,robot.z,dx,dz,hub);
    if(reach>=1)return;
    eye.x=robot.x+dx*reach;
    eye.z=robot.z+dz*reach;
    eye.y=Math.max(eye.y,robot.y+2.05+(1-reach)*2.25);
    // Retain a small horizontal offset so the camera never looks straight
    // down its own up vector, even when pressed against a barrier.
    target.x=robot.x+(target.x-robot.x)*reach-.025*dx*(1-reach);
    target.z=robot.z+(target.z-robot.z)*reach-.025*dz*(1-reach);
}
