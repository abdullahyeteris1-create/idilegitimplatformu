shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
uniform vec4 base_color : source_color = vec4(0.16,0.20,0.24,1.0);
uniform float travel = 0.0;
varying vec3 wp;
float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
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
    float broad=noise(p*0.5,72.0)*0.6+noise(p*2.75,396.0)*0.4;
    float grain=hash(vec2(floor(p.x*75.0),mod(floor(p.y*75.0),10800.0)));
    float fade=1.0-smoothstep(8.0,35.0,length(VERTEX));
    float tracks=pow(abs(sin(p.x*1.0472)),16.0)*0.045;
    ALBEDO=base_color.rgb*(0.92+0.10*broad+0.09*grain*fade-tracks);
    ROUGHNESS=0.79+0.15*broad;
    SPECULAR=0.22;
}
