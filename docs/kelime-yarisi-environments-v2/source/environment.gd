extends Node3D

const LENGTH := 48.0
const ROAD := 12.0
const THEMES := [
	{"name":"Orman yolu", "sky":"b8d9cf", "fog":"b8d9cf", "ground":"749951", "far":"476750", "rock":"687468", "leaf":"32835c", "light":"b3ce68", "accent":"d9ae65", "water":"408c88", "road":"39454a", "sun":"fff0ce"},
	{"name":"Modern şehir", "sky":"b7d6e2", "fog":"b7d6e2", "ground":"cabd9c", "far":"dba283", "rock":"d7c7a6", "leaf":"426f67", "light":"9ab5ac", "accent":"e9b764", "water":"498ba0", "road":"36414a", "sun":"fff2de"},
	{"name":"Karlı dağ", "sky":"c7dce8", "fog":"c7dce8", "ground":"cbdce5", "far":"738b9d", "rock":"657c8e", "leaf":"386b67", "light":"e0ebef", "accent":"e0a966", "water":"699aab", "road":"384750", "sun":"fff0d7"}
]
const CAR_IDS := ["minivan", "taksi", "polis", "spor", "viper"]
const CAR_SPEED_MS := [5000,4000,3000,2500,2000]
const CAR_TEX := [preload("res://assets/minivan.png"), preload("res://assets/taksi.png"), preload("res://assets/polis.png"), preload("res://assets/spor.png"), preload("res://assets/viper.png")]
const WORDS := ["kalem", "kalem", "kale", "kalem", "kalem", "kalem"]
var theme_id := 0
@export_range(0,2) var initial_theme := 0
var lanes := 3
var distance := 0.0
var playing := true
var low := false
var car_id := 0
var player_lane := 1
var root_world: Node3D
var tiles: Array[Node3D] = []
var cam: Camera3D
var env: WorldEnvironment
var sun: DirectionalLight3D
var ui: Control
var car: TextureRect
var hud: Label
var cards: Array[Panel] = []
var shapes: Dictionary = {}
var groups: Dictionary = {}
var colored := StandardMaterial3D.new()
var glowing := StandardMaterial3D.new()
var road_mat := ShaderMaterial.new()
var terrain_mat := ShaderMaterial.new()
var rng := RandomNumberGenerator.new()
var capture_dir := ""
var capture_all := false
var shot_only := false
var stills_only := false
var atlas_dir := ""
var bench_path := ""
var motion_dir := ""
var samples: Array = []
var elapsed := 0.0
var touch_start := Vector2.ZERO

func _ready() -> void:
	colored.vertex_color_use_as_albedo = true
	colored.roughness = 0.86
	glowing.vertex_color_use_as_albedo = true
	glowing.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	road_mat.shader = preload("res://asphalt.gdshader")
	terrain_mat.shader = preload("res://terrain.gdshader")
	_make_shapes()
	env = WorldEnvironment.new()
	env.environment = Environment.new()
	add_child(env)
	sun = DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-52, -32, 0)
	sun.shadow_enabled = true
	sun.shadow_blur = 2.0
	sun.directional_shadow_max_distance = 90
	add_child(sun)
	cam = Camera3D.new()
	cam.position = Vector3(0, 35, -30)
	add_child(cam)
	cam.look_at(Vector3(0, 0, 11))
	cam.fov = 27
	cam.far = 180
	cam.current = true
	_make_ui()
	_set_theme(initial_theme)
	if OS.has_feature("mobile"):
		low = true
		sun.shadow_enabled = false
		get_viewport().scaling_3d_scale = .75
	for arg in OS.get_cmdline_user_args():
		if arg == "--shot":
			shot_only = true
		if arg == "--stills":
			stills_only = true
		if arg.begins_with("--capture="):
			capture_dir = arg.trim_prefix("--capture=")
			capture_all = true
		if arg.begins_with("--atlas="):
			atlas_dir = arg.trim_prefix("--atlas=")
			capture_all = true
		if arg.begins_with("--bench="):
			bench_path = arg.trim_prefix("--bench=")
			capture_all = true
		if arg.begins_with("--motion="):
			motion_dir = arg.trim_prefix("--motion=")
			capture_all = true
	if capture_all:
		if not bench_path.is_empty():
			_benchmark.call_deferred()
		elif not motion_dir.is_empty():
			_export_motion.call_deferred()
		elif not atlas_dir.is_empty():
			_export_atlas.call_deferred()
		else:
			_capture_all.call_deferred()

func _make_shapes() -> void:
	var box := BoxMesh.new()
	box.size = Vector3.ONE
	shapes["box"] = box
	shapes["rock"] = _lathe([Vector2(0.0,0.02),Vector2(0.85,0.05),Vector2(1.0,0.38),Vector2(0.72,0.82),Vector2(0.18,1.0),Vector2(0.0,1.0)], 8, 0.20)
	shapes["crown"] = _lathe([Vector2(0,0),Vector2(0.85,0.12),Vector2(1,0.45),Vector2(0.7,0.84),Vector2(0.05,1)], 9, 0.12)
	shapes["pine"] = _lathe([Vector2(0,0),Vector2(1,0.08),Vector2(0.76,0.32),Vector2(0.88,0.36),Vector2(0.48,0.63),Vector2(0.58,0.66),Vector2(0.0,1)], 8, 0.10)
	shapes["trunk"] = _lathe([Vector2(1,0),Vector2(0.66,0.15),Vector2(0.48,1)], 7, 0.08)
	shapes["mountain"] = _lathe([Vector2(1,0),Vector2(.82,.16),Vector2(.63,.38),Vector2(.46,.55),Vector2(.32,.70),Vector2(.13,.88),Vector2(0,1)], 11, .40)
	shapes["snowpeak"] = _lathe([Vector2(.46,0),Vector2(.32,.33),Vector2(.13,.74),Vector2(0,1)], 11, .40)
	shapes["disk"] = _lathe([Vector2(0,0),Vector2(1,0.03),Vector2(0,0.05)], 12, 0.0)
	shapes["block"] = _chamfer()
	shapes["grass"] = _grass_tuft()
	var orb := SphereMesh.new()
	orb.radius = 1
	orb.height = 2
	orb.radial_segments = 12
	orb.rings = 6
	shapes["orb"] = orb
	shapes["roof"] = _roof_mesh()
	shapes["bough"] = _lathe([Vector2(0,0),Vector2(1,.04),Vector2(.90,.18),Vector2(.60,.55),Vector2(.22,.88),Vector2(0,1)],14,.035)
	shapes["dome"] = _lathe([Vector2(0,0),Vector2(1,0),Vector2(.98,.25),Vector2(.80,.68),Vector2(.4,.94),Vector2(0,1)],16,0.0)

func _lathe(profile: Array, sides: int, irregular: float) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_smooth_group(0)
	var rings: Array = []
	for p in profile:
		var ring: Array = []
		for j in range(sides):
			var a := TAU * j / sides
			var r: float = p.x * (1.0 + irregular * sin(j * 12.989 + 1.2))
			ring.append(Vector3(cos(a)*r, p.y, sin(a)*r))
		rings.append(ring)
	for i in range(rings.size()-1):
		for j in range(sides):
			var k := (j+1)%sides
			for v in [rings[i+1][k], rings[i+1][j], rings[i][j], rings[i][k], rings[i+1][k], rings[i][j]]:
				st.add_vertex(v)
	st.index()
	st.generate_normals()
	return st.commit()

func _chamfer() -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_smooth_group(-1)
	var pts := [Vector2(-.4,-.5),Vector2(.4,-.5),Vector2(.5,-.4),Vector2(.5,.4),Vector2(.4,.5),Vector2(-.4,.5),Vector2(-.5,.4),Vector2(-.5,-.4)]
	for j in range(8):
		var a: Vector2 = pts[j]
		var b: Vector2 = pts[(j+1)%8]
		var p := Vector3(a.x,0,a.y)
		var q := Vector3(b.x,0,b.y)
		var r := Vector3(b.x,1,b.y)
		var s := Vector3(a.x,1,a.y)
		for v in [r,s,p,q,r,p,r,Vector3(0,1,0),s]:
			st.add_vertex(v)
	st.generate_normals()
	return st.commit()

func _grass_tuft() -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_smooth_group(-1)
	for i in range(7):
		var a := TAU*i/7
		var axis := Vector3(cos(a),0,sin(a))
		var cross := Vector3(-sin(a),0,cos(a))
		var base := axis*.12
		var mid := axis*.20+Vector3.UP*(.32+.10*sin(i*4.1))
		var tip := axis*.39+Vector3.UP*(.55+.15*cos(i*2.3))
		for v in [base-cross*.045,mid-cross*.035,tip,base-cross*.045,tip,base+cross*.045,tip,mid-cross*.035,base-cross*.045,base+cross*.045,tip,base-cross*.045]:
			st.add_vertex(v)
	st.generate_normals()
	return st.commit()

func _c(key: String) -> Color:
	return Color.html(str(THEMES[theme_id][key]))

func _put(shape: String, pos: Vector3, scale_v: Vector3, color: Color, rot := 0.0, glow := false) -> void:
	var key := shape + ("_lit" if glow else "")
	if not groups.has(key):
		groups[key] = []
	groups[key].append([Transform3D(Basis(Vector3.UP,rot).scaled_local(scale_v),pos),color])

func _box(pos: Vector3, size: Vector3, color: Color, glow := false) -> void:
	_put("box",pos,size,color,0,glow)

func _tree(x: float, z: float, snow := false, force_pine := false) -> void:
	_tree_model(x,z,rng.randi_range(0,7),snow)

func _building(x: float, z: float, far := false) -> void:
	_house(x,z,rng.randi_range(0,11),false)

func _city_furniture(side: int, z: float) -> void:
	var metal := Color.html("526167")
	var timber := Color.html("aa8058")
	var x := side*8.65
	# Bench with slatted seat, backrest and legs.
	for dz in [-.55,.55]:
		_box(Vector3(x,.25,z+dz),Vector3(.46,.48,.10),metal)
	for j in range(3):
		_box(Vector3(x+(j-1)*.15,.50,z),Vector3(.12,.09,1.5),timber)
		_box(Vector3(x+side*.28,.68+j*.13,z),Vector3(.08,.09,1.5),timber)
	_box(Vector3(x-side*.65,.35,z+1.25),Vector3(.34,.70,.34),metal)
	for dz in [-.95,.95]:
		_put("trunk",Vector3(side*7.55,.04,z+dz),Vector3(.075,.72,.075),metal)

func _parking(side: int, z: float) -> void:
	var x := side*12.5
	var line := Color.html("d6d4c5")
	_box(Vector3(x,.025,z),Vector3(3.1,.05,4.9),Color.html("525f64"))
	for dz in [-2.35,2.35]:
		_box(Vector3(x,.061,z+dz),Vector3(3.0,.018,.08),line)
	_box(Vector3(x+side*1.45,.061,z),Vector3(.08,.018,4.7),line)
	_box(Vector3(x+side*1.05,.15,z),Vector3(.20,.18,1.25),Color.html("a0a7a3"))

func _lamp(x: float, z: float) -> void:
	var metal := Color.html("668d89")
	_box(Vector3(x,.12,z),Vector3(.48,.24,.48),metal)
	_put("trunk",Vector3(x,.2,z),Vector3(.10,3.7,.10),metal)
	_box(Vector3(x-signf(x)*.37,3.85,z),Vector3(.9,.12,.14),metal)
	_box(Vector3(x-signf(x)*.68,3.78,z),Vector3(.52,.12,.27),_c("accent"))
	if int(z)%2==1:
		_put("orb",Vector3(x-signf(x)*.68,3.72,z),Vector3(.21,.24,.21),Color.html("f7e5aa"))
	else:
		_box(Vector3(x+signf(x)*.37,3.85,z),Vector3(.9,.12,.14),metal)
		_put("orb",Vector3(x+signf(x)*.68,3.72,z),Vector3(.21,.24,.21),Color.html("f7e5aa"))

func _shrub(x: float, z: float) -> void:
	var col := _c("leaf").lerp(_c("light"),rng.randf())
	for j in range(3):
		var a := j*TAU/3
		_put("crown",Vector3(x+cos(a)*.25,.015,z+sin(a)*.25),Vector3(.4,.35+rng.randf()*.28,.4),col,a)
	for j in range(3):
		var a := j*TAU/3
		_put("pine",Vector3(x+cos(a)*.42,.02,z+sin(a)*.42),Vector3(.12,.38,.12),_c("light"),a)

func _sign(side: int, z: float) -> void:
	var x := side*7.65
	var steel := Color.html("58666a")
	_box(Vector3(x,.10,z),Vector3(.45,.2,.45),steel)
	_put("trunk",Vector3(x,.15,z),Vector3(.075,2.15,.075),steel)
	_box(Vector3(x,2.0,z),Vector3(.95,.65,.13),_c("rock"))
	_box(Vector3(x,2.0,z-.075),Vector3(.79,.49,.035),_c("accent"))
	for j in range(2):
		var a := PI/4 if j==0 else -PI/4
		var key := "box"
		var data := Transform3D(Basis(Vector3.BACK,a).scaled_local(Vector3(.055,.26,.025)),Vector3(x+.02,2.0+(j-.5)*.15,z-.11))
		if not groups.has(key):
			groups[key] = []
		groups[key].append([data,Color.html("303c45")])

func _make_tile(seed_v: int) -> Node3D:
	rng.seed = seed_v
	groups = {}
	var tile := Node3D.new()
	_box(Vector3(0,-.56,24),Vector3(130,1,48),_c("ground"))
	for side in [-1,1]:
		_box(Vector3(side*6.34,-.015,24),Vector3(.68,.15,48),_c("rock"))
		_box(Vector3(side*5.85,.045,24),Vector3(.10,.018,48),Color.html("e4ddc5"))
		_box(Vector3(side*6.75,.60,24),Vector3(.13,.22,48),Color.html("92a49b"))
		for z in range(0,48,4):
			_box(Vector3(side*6.75,.38,z+.4),Vector3(.17,.86,.19),Color.html("748b89"))
			_box(Vector3(side*6.75,.77,z+.4),Vector3(.21,.16,.23),_c("accent"))
		if theme_id == 1:
			_box(Vector3(side*8.85,-.005,24),Vector3(4.05,.13,48),Color.html("e1c9a0"))
			for zz in range(0,48,2):
				_box(Vector3(side*8.8,.065,zz+1),Vector3(3.5,.012,.025),Color.html("b9a990"))
		for j in range(8):
			var z := 3.0+j*6.0
			var idx := posmod(j+(seed_v-812)*3+(0 if side<0 else 5),12)
			match theme_id:
				0:
					var x: float = side*rng.randf_range(10.2,13.8)
					_tree_model(x,z,idx%8,false)
					_flowers(side*8.3,z+.8,idx)
					_mushrooms(side*9.0,z-1.1)
					_put("orb",Vector3(side*8.6,.15,z+2),Vector3(.8,.37,.6),Color.html("9ba987"),idx)
					_shrub(side*8.7,z-2.1)
					for tuft in range(3):
						_put("grass",Vector3(side*rng.randf_range(7.8,10.2),.02,z+rng.randf_range(-2,2)),Vector3(.8,.85,.8),Color.html("96bc62"),rng.randf()*TAU)
				1:
					_house(side*14.6,z,idx,false)
					if j%2==0:
						_lamp(side*7.7,z)
						_city_furniture(side,z+2)
						_flowers(side*9.1,z-1.6,idx)
					else:
						_put("block",Vector3(side*8.8,.05,z),Vector3(1.6,.35,1.5),Color.html("f4d9b4"))
						_tree_model(side*8.8,z,2,false,.48)
				2:
					_tree_model(side*10.0,z,idx%4,true,.8)
					_put("orb",Vector3(side*8.2,.12,z+1.2),Vector3(.9,.4,1.7),Color.html("f0f5f2"))
					if j%2==0:
						_house(side*15.5,z,idx%6,true)
						_snowman(side*8.5,z-1.5,idx)
					else:
						_sign(side,z)
		match theme_id:
			0:
				_put("orb",Vector3(side*19,-.2,12),Vector3(5,1.4,6),Color.html("99b95c"))
				_put("disk",Vector3(side*14,.02,37),Vector3(3.4,.3,4),Color.html("b9a16c"))
				_pond(side*19,27)
				_house(side*20,5,0,false,true)
				_picnic(side*13.5,37)
				_fence(side*16,36,5)
				for j in range(4):
					_tree_model(side*(22+rng.randf()*5),5+j*12,(j+seed_v)%8,false)
			1:
				_fountain(side*22,26)
				_fence(side*19,7,5)
				_parking(side,40)
				for j in range(3):
					_tree_model(side*22,5+j*17,3,false,.8)
			2:
				_fence(side*12,11,5)
				_pond(side*24,32,true)
				_bridge(side*22,33)
				_put("orb",Vector3(side*31,1,9),Vector3(11,8,15),Color.html("8eabb8"))
				_put("orb",Vector3(side*31,4,9),Vector3(9,6,12),Color.html("e7f2f2"))
				_put("orb",Vector3(side*34,1,36),Vector3(12,10,14),Color.html("a7c3d2"))
				_put("orb",Vector3(side*34,5,36),Vector3(9,7,11),Color.html("edf5f1"))
	_flush(tile)
	var soil := MeshInstance3D.new()
	var soil_plane := PlaneMesh.new()
	soil_plane.size = Vector2(130,48)
	soil.mesh = soil_plane
	soil.material_override = terrain_mat
	soil.position = Vector3(0,-.052,24)
	tile.add_child(soil)
	var road := MeshInstance3D.new()
	var plane := PlaneMesh.new()
	plane.size = Vector2(12,48)
	road.mesh = plane
	road.material_override = road_mat
	road.position = Vector3(0,.035,24)
	tile.add_child(road)
	var marks := Node3D.new()
	marks.name = "Marks"
	tile.add_child(marks)
	_fill_marks(marks)
	return tile

func _fill_marks(parent: Node3D) -> void:
	for child in parent.get_children():
		child.queue_free()
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	var box := BoxMesh.new()
	box.size = Vector3(.07,.012,2.35)
	mm.mesh = box
	mm.instance_count = (lanes-1)*6
	var n := 0
	for lane in range(1,lanes):
		for z in range(6):
			mm.set_instance_transform(n,Transform3D(Basis.IDENTITY,Vector3(-ROAD/2+lane*ROAD/lanes,.049,z*8+2)))
			n += 1
	var inst := MultiMeshInstance3D.new()
	inst.multimesh = mm
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color.html("e8e4d4")
	inst.material_override = mat
	parent.add_child(inst)

func _set_theme(id: int) -> void:
	theme_id = id
	if is_instance_valid(root_world):
		remove_child(root_world)
		root_world.queue_free()
	tiles.clear()
	root_world = Node3D.new()
	add_child(root_world)
	var e := env.environment
	e.background_mode = Environment.BG_COLOR
	e.background_color = _c("sky")
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = _c("sky")
	e.ambient_light_energy = .55
	e.fog_enabled = theme_id == 2
	e.fog_light_color = _c("fog")
	e.fog_density = .0015
	e.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	sun.light_color = _c("sun")
	sun.light_energy = .78
	road_mat.set_shader_parameter("base_color",_c("road"))
	terrain_mat.set_shader_parameter("base_color",_c("ground"))
	for i in range(3):
		var tile := _make_tile(812+theme_id*31+i*19)
		root_world.add_child(tile)
		tiles.append(tile)
	_position_tiles()

func _position_tiles() -> void:
	for i in range(tiles.size()):
		var z := fposmod(i*LENGTH-distance+LENGTH, LENGTH*tiles.size())-LENGTH
		tiles[i].position.z = z

func _make_ui() -> void:
	var layer := CanvasLayer.new()
	add_child(layer)
	ui = Control.new()
	ui.mouse_filter = Control.MOUSE_FILTER_IGNORE
	layer.add_child(ui)
	ui.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	car = TextureRect.new()
	car.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	car.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	car.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ui.add_child(car)
	_refresh_car()
	hud = Label.new()
	hud.text = "KELİME YARIŞI     •     SEVİYE 1     /     120 PUAN"
	hud.add_theme_font_size_override("font_size",20)
	hud.add_theme_color_override("font_color",Color.html("f5f0df"))
	var badge := StyleBoxFlat.new()
	badge.bg_color = Color(0.10,0.15,0.19,.88)
	badge.set_corner_radius_all(14)
	badge.content_margin_left = 22
	badge.content_margin_right = 22
	badge.content_margin_top = 10
	badge.content_margin_bottom = 10
	hud.add_theme_stylebox_override("normal",badge)
	hud.position = Vector2(30,28)
	hud.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ui.add_child(hud)
	for i in range(6):
		var panel := Panel.new()
		var style := StyleBoxFlat.new()
		style.bg_color = Color.html("f8f5eb")
		style.border_color = Color.html("374653")
		style.set_border_width_all(2)
		style.set_corner_radius_all(12)
		style.shadow_color = Color(0,0,0,.24)
		style.shadow_size = 4
		style.shadow_offset = Vector2(0,3)
		panel.add_theme_stylebox_override("panel",style)
		panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
		ui.add_child(panel)
		var label := Label.new()
		label.text = WORDS[i]
		label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		label.add_theme_color_override("font_color",Color.html("182530"))
		label.add_theme_font_size_override("font_size",24)
		panel.add_child(label)
		label.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		cards.append(panel)
	_layout_ui()

func _refresh_car() -> void:
	car.texture = CAR_TEX[car_id]

func _layout_ui() -> void:
	if not is_instance_valid(car):
		return
	var sz := get_viewport().get_visible_rect().size
	var pa := cam.unproject_position(Vector3(-ROAD/2,0,0))
	var pb := cam.unproject_position(Vector3(ROAD/2,0,0))
	var width := absf(pb.x-pa.x)
	var car_w := minf(width/lanes*.58,sz.y*.098)
	var lane_x := sz.x/2-width/2+(player_lane+.5)*width/lanes
	var ratio := float(car.texture.get_height())/car.texture.get_width()
	car.size = Vector2(car_w,car_w*ratio)
	car.position = Vector2(lane_x,sz.y*.82)-car.size/2
	var phase := fposmod(distance+10.0,24.0)
	var z := 20.0 - phase*.7
	for i in range(cards.size()):
		var p := cards[i]
		p.visible = i < lanes
		if i >= lanes:
			continue
		# Project the card row from the same 3D camera as the road.
		var a := cam.unproject_position(Vector3(-ROAD/2,0,z))
		var b := cam.unproject_position(Vector3(ROAD/2,0,z))
		var left := minf(a.x,b.x)
		var right := maxf(a.x,b.x)
		var cw := minf((right-left)/lanes*.88,128)
		var center := left+(i+.5)*(right-left)/lanes
		p.size = Vector2(cw,clampf(cw*.46,24,54))
		p.position = Vector2(center-p.size.x/2,a.y-p.size.y/2)
		p.modulate.a = minf(1.0,minf(phase/1.5,(24.0-phase)/1.5))
		(p.get_child(0) as Label).add_theme_font_size_override("font_size",int(clampf(cw*.25,12,24)))

func _process(delta: float) -> void:
	if playing and not capture_all:
		distance += delta*40000.0/CAR_SPEED_MS[car_id]
	road_mat.set_shader_parameter("travel",fposmod(distance,144.0))
	terrain_mat.set_shader_parameter("travel",fposmod(distance,144.0))
	_position_tiles()
	_layout_ui()
	if not capture_all:
		if Input.is_action_just_pressed("ui_right"):
			player_lane = mini(lanes-1,player_lane+1)
		if Input.is_action_just_pressed("ui_left"):
			player_lane = maxi(0,player_lane-1)

func _unhandled_key_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo and not capture_all:
		if event.keycode >= KEY_1 and event.keycode <= KEY_3:
			_set_theme(int(event.keycode)-int(KEY_1))
		elif event.keycode == KEY_L:
			lanes = 3 if lanes == 6 else lanes+1
			player_lane = int((lanes-1)/2.0)
			for tile in tiles:
				_fill_marks(tile.get_node("Marks"))
		elif event.keycode == KEY_C:
			car_id = (car_id+1)%CAR_TEX.size()
			_refresh_car()
		elif event.keycode == KEY_SPACE:
			playing = not playing
		elif event.keycode == KEY_Q:
			low = not low
			sun.shadow_enabled = not low
			get_viewport().scaling_3d_scale = .75 if low else 1.0

func _unhandled_input(event: InputEvent) -> void:
	if capture_all:
		return
	if event is InputEventScreenTouch and event.pressed:
		touch_start = event.position
	elif event is InputEventScreenTouch and not event.pressed:
		var dx: float = event.position.x-touch_start.x
		if absf(dx)>40:
			player_lane = clampi(player_lane+(1 if dx>0 else -1),0,lanes-1)

func _save_image(path: String) -> void:
	await RenderingServer.frame_post_draw
	var image := get_viewport().get_texture().get_image()
	image.save_png(path)

func _export_motion() -> void:
	get_window().content_scale_size = Vector2i(1200,750)
	DirAccess.make_dir_recursive_absolute(motion_dir)
	for id in range(3):
		_set_theme(id)
		distance = 0
		for j in range(5):
			await get_tree().process_frame
		for frame in range(288):
			distance = frame*.5
			_position_tiles()
			_layout_ui()
			await _save_image(motion_dir.path_join("%02d-%03d.png" % [id+1,frame]))
	get_tree().quit()

func _export_atlas() -> void:
	DirAccess.make_dir_recursive_absolute(atlas_dir)
	root_world.visible = false
	ui.visible = false
	cam.current = false
	var vp := SubViewport.new()
	vp.size = Vector2i(512,512)
	vp.transparent_bg = true
	vp.own_world_3d = true
	vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	add_child(vp)
	var stage := Node3D.new()
	vp.add_child(stage)
	var world_env := WorldEnvironment.new()
	world_env.environment = Environment.new()
	world_env.environment.background_mode = Environment.BG_COLOR
	world_env.environment.background_color = Color(0,0,0,0)
	world_env.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	world_env.environment.ambient_light_color = Color.html("dce9f0")
	world_env.environment.ambient_light_energy = .5
	stage.add_child(world_env)
	var light := DirectionalLight3D.new()
	light.rotation_degrees = Vector3(-52,-32,0)
	light.light_energy = .9
	stage.add_child(light)
	var ac := Camera3D.new()
	ac.projection = Camera3D.PROJECTION_ORTHOGONAL
	stage.add_child(ac)
	ac.current = true
	var names := [[],[],[]]
	for i in range(8):
		names[0].append("tree-%02d" % (i+1))
	for i in range(12):
		names[1].append("building-%02d" % (i+1))
	for i in range(6):
		names[2].append("chalet-%02d" % (i+1))
	var manifest := []
	for id in range(3):
		theme_id = id
		for kind in names[id]:
			for node in stage.get_children():
				if node is MultiMeshInstance3D:
					stage.remove_child(node)
					node.queue_free()
			groups = {}
			rng.seed = 915+id*17
			var model_id := int(str(kind).get_slice("-",1))-1
			match id:
				0:
					_tree_model(0,0,model_id,false)
				1:
					_house(8,0,model_id,false)
				2:
					_house(8,0,model_id,true)
			var bounds := AABB()
			var has_bounds := false
			for key in groups:
				var items: Array = groups[key]
				var mm := MultiMesh.new()
				mm.transform_format = MultiMesh.TRANSFORM_3D
				mm.use_colors = true
				mm.mesh = shapes[str(key).trim_suffix("_lit")]
				mm.instance_count = items.size()
				for i in range(items.size()):
					var tr: Transform3D = items[i][0]
					mm.set_instance_transform(i,tr)
					mm.set_instance_color(i,items[i][1])
					var b: AABB = tr * mm.mesh.get_aabb()
					bounds = bounds.merge(b) if has_bounds else b
					has_bounds = true
				var inst := MultiMeshInstance3D.new()
				inst.multimesh = mm
				inst.material_override = colored
				stage.add_child(inst)
			DirAccess.make_dir_recursive_absolute("res://models")
			var model_root := Node3D.new()
			model_root.name = str(kind).replace("-","_")
			for original in stage.get_children():
				if original is MultiMeshInstance3D:
					var copy := original.duplicate()
					if id > 0:
						copy.position.x = -8.0
					model_root.add_child(copy)
					copy.owner = model_root
			var packed := PackedScene.new()
			packed.pack(model_root)
			ResourceSaver.save(packed,"res://models/%d-%s.tscn" % [id+1,kind])
			model_root.free()
			var center := bounds.get_center()
			ac.position = center+Vector3(0,35,-41).normalized()*40
			ac.look_at(center)
			var extent := 0.0
			for corner in range(8):
				var pt := ac.to_local(bounds.get_endpoint(corner))
				extent = maxf(extent,maxf(absf(pt.x),absf(pt.y)))
			ac.size = maxf(1.0,extent*2.2)
			ac.position = center+Vector3(0,35,-41).normalized()*maxf(40,ac.size*2)
			ac.look_at(center)
			ac.far = 250
			for j in range(3):
				await RenderingServer.frame_post_draw
			var file := "%d-%s.png" % [id+1,kind]
			vp.get_texture().get_image().save_png(atlas_dir.path_join(file))
			manifest.append({"theme":id+1,"asset":kind,"file":file,"size":512,"camera_size":ac.size})
	var f := FileAccess.open(atlas_dir.path_join("sprites.json"),FileAccess.WRITE)
	f.store_string(JSON.stringify(manifest,"\t"))
	f.close()
	get_tree().quit()

func _benchmark() -> void:
	get_window().content_scale_size = Vector2i(900,1200)
	Engine.max_fps = 0
	DisplayServer.window_set_vsync_mode(DisplayServer.VSYNC_DISABLED)
	var results := []
	for id in range(3):
		_set_theme(id)
		for quality in ["high","low"]:
			sun.shadow_enabled = quality == "high"
			get_viewport().scaling_3d_scale = 1.0 if quality == "high" else .75
			for j in range(20):
				await RenderingServer.frame_post_draw
			var start := Time.get_ticks_usec()
			var last := start
			var times: Array[float] = []
			while Time.get_ticks_usec()-start < 3000000:
				await RenderingServer.frame_post_draw
				var now := Time.get_ticks_usec()
				times.append((now-last)/1000.0)
				last = now
				distance += .04
				_position_tiles()
				_layout_ui()
			times.sort()
			var proc_out := []
			OS.execute("powershell.exe",["-NoProfile","-Command","(Get-Process -Id %d).WorkingSet64" % OS.get_process_id()],proc_out)
			var ws := int(str(proc_out[0]).strip_edges()) if proc_out.size()>0 else 0
			results.append({"theme":THEMES[id]["name"],"quality":quality,"fps":times.size()/((last-start)/1000000.0),"p95_ms":times[int((times.size()-1)*.95)],"working_set_bytes":ws,"draw_calls":Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME),"vsync":DisplayServer.window_get_vsync_mode(),"max_fps":Engine.max_fps,"static_memory_bytes":Performance.get_monitor(Performance.MEMORY_STATIC),"video_memory_bytes":Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED)})
	var f := FileAccess.open(bench_path,FileAccess.WRITE)
	f.store_string(JSON.stringify({"viewport":"900x1200","renderer":RenderingServer.get_video_adapter_name(),"samples":results},"\t"))
	f.close()
	get_tree().quit()

func _capture_all() -> void:
	DirAccess.make_dir_recursive_absolute(capture_dir)
	if shot_only:
		for j in range(12):
			await get_tree().process_frame
		await _save_image(capture_dir.path_join("sample.png"))
		get_tree().quit()
		return
	var perf := []
	for id in range(THEMES.size()):
		_set_theme(id)
		distance = 0
		ui.visible = false
		for j in range(8):
			await get_tree().process_frame
		await _save_image(capture_dir.path_join("%02d-scene.png" % (id+1)))
		ui.visible = true
		await _save_image(capture_dir.path_join("%02d-wide-game.png" % (id+1)))
		get_window().content_scale_size = Vector2i(900,1200)
		for j in range(4):
			await get_tree().process_frame
		_layout_ui()
		await _save_image(capture_dir.path_join("%02d-game.png" % (id+1)))
		get_window().content_scale_size = Vector2i(1600,1000)
		for j in range(4):
			await get_tree().process_frame
		if stills_only:
			continue
		var start := Time.get_ticks_msec()
		var count := 0
		while Time.get_ticks_msec()-start < 1800:
			await RenderingServer.frame_post_draw
			count += 1
		var seconds := (Time.get_ticks_msec()-start)/1000.0
		perf.append({"theme":THEMES[id]["name"],"fps":count/seconds,"draw_calls":Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME),"vertices":Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME),"static_memory_bytes":Performance.get_monitor(Performance.MEMORY_STATIC),"video_memory_bytes":Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED)})
		sun.shadow_enabled = false
		get_viewport().scaling_3d_scale = .75
		for j in range(8):
			await get_tree().process_frame
		start = Time.get_ticks_msec()
		count = 0
		while Time.get_ticks_msec()-start < 1800:
			await RenderingServer.frame_post_draw
			count += 1
		(perf[-1] as Dictionary)["low_fps"] = count/((Time.get_ticks_msec()-start)/1000.0)
		sun.shadow_enabled = true
		get_viewport().scaling_3d_scale = 1.0
		for frame in range(48):
			distance = frame*3.0
			road_mat.set_shader_parameter("travel",distance)
			terrain_mat.set_shader_parameter("travel",distance)
			_position_tiles()
			_layout_ui()
			await _save_image(capture_dir.path_join("%02d-motion-%02d.png" % [id+1,frame]))
	var f := FileAccess.open(capture_dir.path_join("performance.json"),FileAccess.WRITE)
	f.store_string(JSON.stringify({"renderer":RenderingServer.get_video_adapter_name(),"viewport":"1600x1000","samples":perf}, "\t"))
	f.close()
	get_tree().quit()

func _roof_mesh() -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var a := Vector3(-.5,0,-.5)
	var b := Vector3(.5,0,-.5)
	var c := Vector3(0,1,-.5)
	var d := Vector3(-.5,0,.5)
	var e := Vector3(.5,0,.5)
	var f := Vector3(0,1,.5)
	for v in [b,c,a,f,e,d,f,d,a,c,f,a,e,f,c,b,e,c,d,e,b,a,d,b]:
		st.add_vertex(v)
	st.generate_normals()
	return st.commit()

func _flush(parent: Node3D) -> void:
	for key in groups:
		var items: Array = groups[key]
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.use_colors = true
		mm.mesh = shapes[str(key).trim_suffix("_lit")]
		mm.instance_count = items.size()
		for i in range(items.size()):
			mm.set_instance_transform(i,items[i][0])
			mm.set_instance_color(i,items[i][1])
		var node := MultiMeshInstance3D.new()
		node.multimesh = mm
		node.material_override = glowing if str(key).ends_with("_lit") else colored
		parent.add_child(node)

func _tree_model(x: float,z: float,kind: int,snow: bool, factor := 1.0) -> void:
	var colors := ["398c58","65a955","83b955","259480","dfad45","dc7d42","85ae45","397761"]
	var leaf := Color.html(colors[kind%8])
	var h: float = [5.3,4.6,4.4,5.7,4.9,4.2,6.0,5.0][kind%8]*factor*rng.randf_range(.88,1.12)
	var trunk := Color.html("936440") if kind!=6 else Color.html("e0d1af")
	_put("trunk",Vector3(x,0,z),Vector3(.24*factor,h*.65,.24*factor),trunk)
	if kind%8 in [0,1] or snow:
		var tiers: int = 5 if kind%8==1 else 4
		for j in range(tiers):
			var r := h*(.24-j*.035) if kind%8==1 else h*(.29-j*.048)
			var y := h*(.22+j*.17)
			_put("bough",Vector3(x,y,z),Vector3(r,h*.30,r),leaf.lightened(j*.05))
			if snow:
				_put("dome",Vector3(x,y+h*.09,z),Vector3(r*.78,h*.26,r*.78),Color.html("f0f6ed"))
	else:
		var count: int = [5,5,4,8,6,3,5,9][kind%8]
		for j in range(count):
			var a := j*TAU/count
			var r: float = h*([.23,.23,.29,.24,.24,.32,.19,.15][kind%8])
			var sy: float = h*([.25,.25,.30,.20,.24,.32,.38,.42][kind%8])
			_put("orb",Vector3(x+cos(a)*h*(.26 if kind==7 else .18),h*(.55 if kind==7 else .68)+sin(j*2.4)*h*.09,z+sin(a)*h*.18),Vector3(r,sy,r),leaf.lightened((j%3)*.07),a)
		_put("orb",Vector3(x,h*.82,z),Vector3(h*.22,h*.27,h*.22),leaf.lightened(.1))

func _flowers(x: float,z: float,kind: int) -> void:
	var colors := ["ffc76b","ec8693","a296de","f5eee0","e89d58"]
	for j in range(5):
		var px := x+sin(j*2.4)*.43
		var pz := z+cos(j*2.4)*.43
		_put("trunk",Vector3(px,.05,pz),Vector3(.035,.38,.035),Color.html("50915c"))
		for k in range(5):
			var a := k*TAU/5
			_put("orb",Vector3(px+cos(a)*.10,.42,pz+sin(a)*.10),Vector3(.10,.055,.10),Color.html(colors[kind%5]))
		_put("orb",Vector3(px,.45,pz),Vector3(.06,.05,.06),Color.html("f4ce64"))

func _mushrooms(x: float,z: float) -> void:
	for j in range(3):
		var px := x+j*.25
		var pz := z+sin(j*2.4)*.35
		var scale_v := .8+j*.19
		_put("trunk",Vector3(px,0,pz),Vector3(.07,.26,.07)*scale_v,Color.html("f2dfb0"))
		_put("dome",Vector3(px,.24*scale_v,pz),Vector3(.24,.16,.24)*scale_v,Color.html("d5785f"))
		_put("orb",Vector3(px,.37*scale_v,pz),Vector3(.04,.025,.04),Color.html("fff0cf"))

func _house(x: float,z: float,kind: int,winter: bool,cabin := false) -> void:
	kind = kind%6 if winter else kind%12
	var walls := ["f1d58f","e9b18b","e69284","91c9bc","8ebecf","eadcb6","eabca8","edc782","85bfc6","e9cfb0","d5b5ba","b7c999"]
	var roofs := ["b85445","d88945","39715d","a76445","bd5a4b","567d79"]
	var floors: int = [1,2,3,4,2,2,1,3,2,1,3,2][kind]
	var w: float = [4.6,4.3,3.7,4.8,4.5,5.2,4.6,3.8,4.9,5.0,4.1,4.7][kind]
	var d := 4.0+(kind%3)*.45
	if winter:
		floors = 1+kind%2
		w = 4.3+kind*.16
	var h := floors*1.65+.35
	var wall := Color.html(walls[kind])
	if winter or cabin:
		wall = Color.html(["bf8b5a","d3a671","e8c79b","b98b70","c7b18a","cba387"][kind%6])
	var roof := Color.html(roofs[kind%6])
	var glass := Color.html("f6d781") if winter else Color.html("76b9c6")
	_put("block",Vector3(x,0,z),Vector3(w+.35,.28,d+.35),Color.html("e5d5b9"))
	_put("block",Vector3(x,.25,z),Vector3(w,h,d),wall)
	# Ground floor plinth and corner trims.
	_box(Vector3(x,.46,z),Vector3(w+.08,.28,d+.08),wall.darkened(.12))
	for sx in [-1,1]:
		_box(Vector3(x+sx*(w*.48),.35+h*.5,z-d*.505),Vector3(.15,h,.11),Color.html("f4e6cd"))
	# Gables, mansard, hip-like double roofs, terrace, asymmetrical canopy.
	if kind==3 and not winter and not cabin:
		_put("block",Vector3(x,h+.25,z),Vector3(w+.25,.24,d+.25),Color.html("e9e2ce"))
		_put("block",Vector3(x+.35,h+.49,z+.25),Vector3(w*.6,1.15,d*.6),glass)
	elif kind in [2,7,10] and not winter:
		_put("roof",Vector3(x,h+.25,z),Vector3(w+0.6,1.5,d+.6),roof)
		_put("block",Vector3(x,h+.15,z-d*.40),Vector3(w+.3,.65,.5),roof.lightened(.12))
	else:
		_put("roof",Vector3(x,h+.25,z),Vector3(w+.7,1.2+(kind%3)*.25,d+.7),roof)
		_box(Vector3(x,h+.25,z),Vector3(w+.8,.14,d+.8),roof.darkened(.12))
	if winter:
		_put("roof",Vector3(x,h+.60,z),Vector3(w+.15,1.08+(kind%3)*.25,d+.15),Color.html("f2f6ec"))
		# Keep colorful eaves visible underneath snow.
		_put("orb",Vector3(x-w*.25,.22,z-d*.45),Vector3(1.3,.35,.55),Color.html("f0f5ed"))
	if kind%3==0 or winter:
		_box(Vector3(x+w*.28,h+1.1,z+d*.18),Vector3(.42,1.0,.52),Color.html("bc8163"))
		_box(Vector3(x+w*.28,h+1.61,z+d*.18),Vector3(.57,.16,.65),Color.html("ece1c9"))
	for floor_v in range(floors):
		var y := 1.25+floor_v*1.65
		for col in [-1,1]:
			var px: float = x+col*w*.25
			_box(Vector3(px,y,z-d*.508),Vector3(.87,1.05,.12),Color.html("f7eacb"))
			_box(Vector3(px,y,z-d*.528),Vector3(.67,.81,.13),glass)
			_box(Vector3(px,y,z-d*.55),Vector3(.05,.81,.04),Color.html("f7eacb"))
			_box(Vector3(px,y,z-d*.555),Vector3(.68,.055,.045),Color.html("f7eacb"))
			if kind%3!=0:
				for dx in [-.49,.49]:
					_box(Vector3(px+dx,y,z-d*.535),Vector3(.18,.93,.08),roof)
		# Road-facing windows, balconies and flower boxes.
		for col in [-1,1]:
			var pz: float = z+col*d*.25
			_box(Vector3(x-signf(x)*w*.505,y,pz),Vector3(.13,1.02,.84),Color.html("f7eacb"))
			_box(Vector3(x-signf(x)*w*.525,y,pz),Vector3(.13,.80,.65),glass)
			_box(Vector3(x-signf(x)*w*.55,y,pz),Vector3(.04,.80,.05),Color.html("f7eacb"))
		if floor_v>0 and (kind in [1,4,5,8,11] or winter):
			var bx := x-signf(x)*(w*.5+.35)
			_box(Vector3(bx,y-.61,z),Vector3(.85,.14,d*.8),roof)
			_box(Vector3(bx-signf(x)*.37,y-.20,z),Vector3(.07,.12,d*.8),Color.html("ece5d0"))
			for jj in range(7):
				_box(Vector3(bx-signf(x)*.37,y-.38,z-d*.38+jj*d*.126),Vector3(.05,.50,.05),Color.html("ece5d0"))
	if winter:
		if kind in [1,3,5]:
			var wing_x := x+signf(x)*w*.42
			_put("block",Vector3(wing_x,.25,z+d*.35),Vector3(w*.65,h*.6,d*.75),wall)
			_put("roof",Vector3(wing_x,h*.6+.25,z+d*.35),Vector3(w*.75,.9,d*.9),roof)
		if kind in [0,2,4]:
			var porch_x := x-signf(x)*(w*.5+.5)
			_box(Vector3(porch_x,.25,z),Vector3(1.7,.23,d*.8),roof)
			_box(Vector3(porch_x,2.05,z),Vector3(1.9,.15,d*.85),roof)
			for dz in [-d*.34,d*.34]:
				_put("trunk",Vector3(porch_x-signf(x)*.7,.35,z+dz),Vector3(.09,1.7,.09),wall)
		if kind in [2,5]:
			_put("roof",Vector3(x,h+.9,z-d*.32),Vector3(1.5,.8,1.6),roof)
			_box(Vector3(x,h+.8,z-d*.34),Vector3(1.1,.8,.6),wall)
			_box(Vector3(x,h+1,z-d*.65),Vector3(.55,.45,.06),glass)
	if winter or cabin:
		for j in range(int(h/.32)):
			_box(Vector3(x,.65+j*.32,z-d*.51),Vector3(w,.045,.06),wall.darkened(.12))
	if kind==3 and not winter:
		for floor_v in range(floors):
			var y := 1.2+floor_v*1.65
			_box(Vector3(x-signf(x)*w*.56,y,z),Vector3(.14,1.35,d*.92),Color.html("71bbc7"))
			_box(Vector3(x,y,z-d*.56),Vector3(w*.92,1.35,.14),Color.html("71bbc7"))
			for j in range(5):
				_box(Vector3(x-signf(x)*w*.58,y,z-d*.44+j*d*.22),Vector3(.08,1.4,.06),Color.html("dbe9d8"))
				_box(Vector3(x-w*.44+j*w*.22,y,z-d*.58),Vector3(.06,1.4,.08),Color.html("dbe9d8"))
	# Door and striped shop awnings.
	_box(Vector3(x-signf(x)*w*.54,1.03,z),Vector3(.15,1.5,.74),roof.darkened(.12))
	_put("orb",Vector3(x-signf(x)*w*.64,1.0,z-.20),Vector3(.06,.06,.06),Color.html("e4b95c"))
	if kind in [6,8,9] and not winter and not cabin:
		for j in range(7):
			_box(Vector3(x-signf(x)*(w*.5+.60),2.0,z-d*.45+(j+.5)*d*.9/7),Vector3(1.35,.18,d*.9/7),roof if j%2==0 else Color.html("f6e9cd"))
		_box(Vector3(x-signf(x)*w*.52,2.50,z),Vector3(.13,.50,2.6),roof)
		for j in range(3):
			_put("orb",Vector3(x-signf(x)*w*.62,2.5,z-.6+j*.6),Vector3(.04,.09,.13),Color.html("f9e8b7"))
	if kind in [0,1,5,11] or winter or cabin:
		_fence(x-signf(x)*(w*.5+1.35),z,4)
		if not winter:
			_flowers(x-signf(x)*(w*.5+.8),z+1.2,kind)

func _fence(x: float,z: float,length_v: float) -> void:
	var col := Color.html("d6b180") if theme_id==0 else Color.html("f0dfb8")
	for j in range(int(length_v/.65)+1):
		_put("trunk",Vector3(x,0,z-length_v/2+j*.65),Vector3(.085,1,.085),col)
	for y in [.35,.72]:
		_box(Vector3(x,y,z),Vector3(.09,.12,length_v),col)

func _pond(x: float,z: float,ice := false) -> void:
	_put("orb",Vector3(x,-.21,z),Vector3(3.2,.24,2.4),Color.html("b4c68b") if not ice else Color.html("edf5ef"))
	_put("disk",Vector3(x,.11,z),Vector3(2.8,.2,2.0),Color.html("51c1bb") if not ice else Color.html("81d0d9"))
	for j in range(5):
		var a := TAU*j/5
		_put("orb",Vector3(x+cos(a)*2.8,.2,z+sin(a)*1.9),Vector3(.43,.3,.34),Color.html("b0bd99") if not ice else Color.html("e8f4ee"))

func _picnic(x: float,z: float) -> void:
	var wood := Color.html("bd8855")
	_box(Vector3(x,.9,z),Vector3(1.6,.14,2.1),wood)
	for s in [-1,1]:
		_box(Vector3(x+s*1,.5,z),Vector3(.42,.13,2.1),wood)
		for dz in [-.65,.65]:
			_box(Vector3(x+s*.53,.4,z+dz),Vector3(.14,.8,.14),wood)
			_box(Vector3(x+s*1,.24,z+dz),Vector3(.1,.48,.1),wood)

func _fountain(x: float,z: float) -> void:
	var stone := Color.html("e5d3ad")
	_put("disk",Vector3(x,.06,z),Vector3(3.1,2,3.1),Color.html("92b573"))
	_put("dome",Vector3(x,.1,z),Vector3(1.7,.28,1.7),stone)
	_put("disk",Vector3(x,.39,z),Vector3(1.45,1,1.45),Color.html("69c4d4"))
	_put("trunk",Vector3(x,.2,z),Vector3(.28,1.5,.28),stone)
	_put("dome",Vector3(x,1.3,z),Vector3(.85,.25,.85),stone)
	_put("orb",Vector3(x,1.7,z),Vector3(.18,.55,.18),Color.html("8cd5df"))
	for j in range(4):
		var a := j*TAU/4
		_flowers(x+cos(a)*2.4,z+sin(a)*2.4,j)

func _snowman(x: float,z: float,kind: int) -> void:
	var snow := Color.html("f8f4df")
	_put("orb",Vector3(x,.48,z),Vector3(.50,.50,.50),snow)
	_put("orb",Vector3(x,1.08,z),Vector3(.34,.34,.34),snow)
	var hat := Color.html(["cb6851","32938f","daab4f"][kind%3])
	_put("disk",Vector3(x,1.38,z),Vector3(.40,.5,.40),hat)
	_put("trunk",Vector3(x,1.40,z),Vector3(.24,.36,.24),hat)
	_box(Vector3(x,1.0,z-.30),Vector3(.55,.15,.16),hat)
	for dx in [-.12,.12]:
		_put("orb",Vector3(x+dx,1.17,z-.31),Vector3(.045,.045,.045),Color.html("42565c"))
	_put("trunk",Vector3(x,1.08,z-.35),Vector3(.07,.12,.07),Color.html("df9452"))

func _bridge(x: float,z: float) -> void:
	for j in range(12):
		_box(Vector3(x,.35,z-2.2+j*.4),Vector3(2.5,.17,.36),Color.html("b38c65"))
	for dx in [-1.1,1.1]:
		_fence(x+dx,z,4.4)




