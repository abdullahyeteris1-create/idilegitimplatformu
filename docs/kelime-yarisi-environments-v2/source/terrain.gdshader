shader_type spatial;
render_mode diffuse_burley, specular_disabled;
uniform vec4 base_color : source_color;
uniform float travel = 0.0;
varying vec3 wp;
float hash(vec2 p) {
    vec3 q=fract(vec3(p.xyx)*0.1031);
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
}
float noise(vec2 p, float period) {
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.0-2.0*f);
    vec2 a=vec2(i.x,mod(i.y,period));
    vec2 b=vec2(i.x,mod(i.y+1.0,period));
    return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),
               mix(hash(b),hash(b+vec2(1,0)),f.x),f.y);
}
void vertex() { wp=(MODEL_MATRIX*vec4(VERTEX,1.0)).xyz; }
void fragment() {
    vec2 p=wp.xz+vec2(0.0,travel);
    float n=noise(p*.25,36.0)*.55+noise(p*1.375,198.0)*.30+noise(p*5.5,792.0)*.15;
    ALBEDO=base_color.rgb*(.73+.43*n);
    ROUGHNESS=1.0;
}
