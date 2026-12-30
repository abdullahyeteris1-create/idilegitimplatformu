import * as THREE from "three";
import { GLTFLoader } from "./vendor/addons/loaders/GLTFLoader.js";

(() => {
  "use strict";

  const gallery = document.getElementById("wrsGallery");
  const stage = document.getElementById("wrsStage");
  const canvasHost = document.getElementById("wrsThreeCanvas");
  const fallbackImage = document.getElementById("wrsFallbackImage");
  const status = document.getElementById("wrsStageStatus");
  const vehicleName = document.getElementById("wrsVehicleName");
  const speedValue = document.getElementById("wrsSpeedValue");
  const difficultyValue = document.getElementById("wrsDifficultyValue");
  const difficultyMeter = document.getElementById("wrsDifficultyMeter");
  const count = document.getElementById("wrsGalleryCount");
  const cardGrid = document.getElementById("segCar");
  const app = document.getElementById("app");

  if (!gallery || !stage || !canvasHost || !fallbackImage || !cardGrid || !window.__game) return;

  const MODELS = {
    tractor: { file: "tractor.glb", difficulty: 1 },
    taksi: { file: "motorcycle.glb", difficulty: 4 },
    polis: { file: "police.glb", difficulty: 3 },
    spor: { file: "sport.glb", difficulty: 3 },
    viper: { file: "viper-gts.glb", difficulty: 4 },
    "new-vehicle": { file: "togg-t10x.glb", difficulty: 2 },
  };
  const SPRITES = {
    tractor: "/assets/word-race/tractor.png",
    taksi: "/assets/word-race/motorcycle-v1.png",
    polis: "/assets/word-race/police-v2.png",
    spor: "/assets/word-race/red-supercar.png",
    viper: "/assets/word-race/viper-gts.png",
    "new-vehicle": "/assets/word-race/togg-t10x.png",
  };
  const DIFFICULTY_LABELS = ["", "Çok kolay", "Kolay", "Orta", "Zor", "Çok zor"];
  const REDUCED_MOTION = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const LOW_PERFORMANCE = (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 2)
    || (navigator.deviceMemory > 0 && navigator.deviceMemory <= 2);

  let renderer = null;
  let scene = null;
  let camera = null;
  let currentVehicle = null;
  let currentId = null;
  let activeModelRequest = null;
  let loadSequence = 0;
  let animationFrame = 0;
  let resizeObserver = null;
  let screenObserver = null;
  let dragging = false;
  let lastPointerX = 0;
  let previousFrameTime = performance.now();
  let disposed = false;
  let fallbackOnly = LOW_PERFORMANCE;

  app?.classList.add("showroom-open");
  const selectorHeading = cardGrid.previousElementSibling;
  if (selectorHeading?.tagName === "H2") selectorHeading.textContent = "Araç seçimi";

  function selectedCar() {
    return window.__game.getSelectedCarModel?.() || window.__game.CARS?.[0];
  }

  function syncCardAccents() {
    const cars = window.__game.CARS || [];
    [...cardGrid.querySelectorAll("button")].forEach((button, index) => {
      const car = cars[index];
      if (car?.accent) button.style.setProperty("--wrs-card-accent", car.accent);
      if (car) button.setAttribute("aria-label", `${car.name}, ${car.speedMs} ms`);
    });
  }

  function setDifficulty(value) {
    if (!difficultyMeter) return;
    difficultyMeter.textContent = "";
    for (let index = 1; index <= 5; index += 1) {
      const segment = document.createElement("i");
      segment.className = index <= value ? "is-on" : "";
      segment.setAttribute("aria-hidden", "true");
      difficultyMeter.appendChild(segment);
    }
    difficultyMeter.setAttribute("aria-label", `${DIFFICULTY_LABELS[value]}, ${value} üzerinden 5`);
    if (difficultyValue) difficultyValue.textContent = `${DIFFICULTY_LABELS[value]} · ${value}/5`;
  }

  function updateVehicleInfo(car) {
    const cars = window.__game.CARS || [];
    const index = cars.findIndex((entry) => entry.id === car.id);
    if (vehicleName) vehicleName.textContent = car.name;
    if (speedValue) speedValue.textContent = `${car.speedMs} ms`;
    if (count) count.innerHTML = `<strong>${String(index + 1).padStart(2, "0")}</strong> / ${String(cars.length).padStart(2, "0")}`;
    setDifficulty(MODELS[car.id]?.difficulty || 3);
  }

  function setPngFallback(message) {
    fallbackOnly = true;
    gallery.dataset.renderMode = "png";
    gallery.dataset.state = "fallback";
    stage.classList.add("is-png-fallback");
    stage.classList.remove("is-loading", "is-loaded");
    if (status) status.textContent = message || "PNG önizleme · 3D bu cihazda kapalı";
  }

  function initializeRenderer() {
    if (fallbackOnly) {
      setPngFallback("PNG önizleme · bu cihaz için daha akıcı");
      return false;
    }

    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "low-power",
        premultipliedAlpha: false,
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.setAttribute("aria-hidden", "true");
      canvasHost.appendChild(renderer.domElement);

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(33, 1, 0.1, 60);
      camera.position.set(4.5, 3.15, 5.8);
      camera.lookAt(0, 0.98, 0);

      scene.add(new THREE.HemisphereLight(0xc9e4ff, 0x10172a, 2.0));
      scene.add(new THREE.AmbientLight(0xffffff, 0.48));

      const keyLight = new THREE.DirectionalLight(0xe4f3ff, 3.1);
      keyLight.position.set(-3.5, 6.5, 4.2);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -4;
      keyLight.shadow.camera.right = 4;
      keyLight.shadow.camera.top = 4;
      keyLight.shadow.camera.bottom = -4;
      keyLight.shadow.bias = -0.0005;
      scene.add(keyLight);

      const blueRim = new THREE.PointLight(0x3dbdff, 22, 8, 2);
      blueRim.position.set(-3.8, 1.8, -2.6);
      scene.add(blueRim);
      const violetRim = new THREE.PointLight(0x9a6bff, 18, 8, 2);
      violetRim.position.set(3.8, 1.6, -2.2);
      scene.add(violetRim);

      const stageBase = new THREE.Mesh(
        new THREE.CylinderGeometry(1.88, 2.02, 0.18, 96),
        new THREE.MeshStandardMaterial({ color: 0x141e32, metalness: 0.78, roughness: 0.3 }),
      );
      stageBase.position.y = 0.07;
      stageBase.receiveShadow = true;
      scene.add(stageBase);

      const platformTop = new THREE.Mesh(
        new THREE.CircleGeometry(1.86, 96),
        new THREE.MeshStandardMaterial({ color: 0x111a2b, metalness: 0.45, roughness: 0.38 }),
      );
      platformTop.rotation.x = -Math.PI / 2;
      platformTop.position.y = 0.165;
      platformTop.receiveShadow = true;
      scene.add(platformTop);

      const outerRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.84, 0.026, 12, 128),
        new THREE.MeshStandardMaterial({ color: 0x79dcff, emissive: 0x1686cf, emissiveIntensity: 1.7, metalness: 0.7, roughness: 0.2 }),
      );
      outerRing.rotation.x = Math.PI / 2;
      outerRing.position.y = 0.18;
      scene.add(outerRing);

      const innerRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.58, 0.012, 8, 128),
        new THREE.MeshStandardMaterial({ color: 0xc5a7ff, emissive: 0x7149d6, emissiveIntensity: 1.35, metalness: 0.65, roughness: 0.24 }),
      );
      innerRing.rotation.x = Math.PI / 2;
      innerRing.position.y = 0.19;
      scene.add(innerRing);

      resizeRenderer();
      renderer.domElement.addEventListener("webglcontextlost", handleContextLost, false);
      gallery.dataset.renderMode = "webgl";
      return true;
    } catch (error) {
      console.warn("Kelime Yarışı showroom PNG fallback etkin:", error);
      fallbackOnly = true;
      disposeRenderer();
      setPngFallback("PNG önizleme · WebGL kullanılamıyor");
      return false;
    }
  }

  function resizeRenderer() {
    if (!renderer || !camera) return;
    const width = Math.max(1, stage.clientWidth);
    const height = Math.max(1, stage.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function disposeObject(root) {
    if (!root) return;
    root.traverse((object) => {
      if (object.geometry?.dispose) object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : object.material ? [object.material] : [];
      for (const material of materials) {
        for (const value of Object.values(material)) {
          if (value?.isTexture) value.dispose();
        }
        material.dispose?.();
      }
    });
  }

  function removeCurrentVehicle() {
    if (!currentVehicle) return;
    scene?.remove(currentVehicle);
    disposeObject(currentVehicle);
    currentVehicle = null;
    currentId = null;
    gallery.dataset.activeModelCount = "0";
  }

  function cancelModelRequest() {
    activeModelRequest?.abort();
    activeModelRequest = null;
  }

  function loadVehicle(car) {
    if (!car || disposed) return;
    const model = MODELS[car.id];
    updateVehicleInfo(car);
    fallbackImage.src = SPRITES[car.id] || SPRITES.tractor;
    fallbackImage.alt = `${car.name} için PNG önizlemesi`;
    gallery.dataset.activeCar = car.id;
    if (!model || fallbackOnly || !renderer || !scene) {
      removeCurrentVehicle();
      setPngFallback("PNG önizleme · 3D kullanılamıyor");
      return;
    }
    if (currentId === car.id && currentVehicle) return;

    const sequence = ++loadSequence;
    cancelModelRequest();
    removeCurrentVehicle();
    stage.classList.remove("is-loaded", "is-png-fallback");
    stage.classList.add("is-loading");
    gallery.dataset.state = "loading";
    if (status) status.textContent = "ORİJİNAL GLB · YÜKLENİYOR";

    const loader = new GLTFLoader();
    const modelUrl = `/assets/word-race/showroom/models/${model.file}`;
    const controller = new AbortController();
    activeModelRequest = controller;
    fetch(modelUrl, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`GLB request failed (${response.status})`);
        return response.arrayBuffer();
      })
      .then((data) => new Promise((resolve, reject) => loader.parse(data, "", resolve, reject)))
      .then((gltf) => {
      if (disposed || sequence !== loadSequence) {
        disposeObject(gltf.scene);
        return;
      }

      const object = gltf.scene;
      object.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(object);
      const size = bounds.getSize(new THREE.Vector3());
      const center = bounds.getCenter(new THREE.Vector3());
      const longestSide = Math.max(size.x, size.y, size.z, 0.001);
      const scale = 2.9 / longestSide;
      object.scale.setScalar(scale);
      object.position.set(-center.x * scale, 0.18 - bounds.min.y * scale, -center.z * scale);
      object.traverse((part) => {
        if (part.isMesh) {
          part.castShadow = true;
          part.receiveShadow = true;
        }
      });

      const wrapper = new THREE.Group();
      wrapper.add(object);
      // The provided vehicle GLBs use the same forward axis; this angle gives a front three-quarter showroom view.
      wrapper.rotation.y = Math.PI;
      scene.add(wrapper);
      currentVehicle = wrapper;
      currentId = car.id;
      gallery.dataset.activeModelCount = "1";
      gallery.dataset.loadedModel = car.id;
      gallery.dataset.state = "ready";
      stage.classList.remove("is-loading", "is-png-fallback");
      stage.classList.add("is-loaded");
      if (status) status.textContent = "3D STÜDYO · SÜRÜKLEYEREK DÖNDÜR";
      activeModelRequest = null;
    })
      .catch((error) => {
      if (disposed || sequence !== loadSequence || error?.name === "AbortError") return;
      console.warn(`Kelime Yarışı showroom GLB yüklenemedi: ${model.file}`, error);
      removeCurrentVehicle();
      setPngFallback("PNG önizleme · GLB yüklenemedi");
      activeModelRequest = null;
    });
  }

  function selectCurrentFromGame() {
    if (disposed) return;
    syncCardAccents();
    const car = selectedCar();
    if (car) loadVehicle(car);
  }

  function animate(now) {
    if (disposed || !renderer || !scene || !camera) return;
    const delta = Math.min(80, Math.max(0, now - previousFrameTime));
    previousFrameTime = now;
    if (currentVehicle && !REDUCED_MOTION && !dragging) {
      currentVehicle.rotation.y += (delta / 11000) * Math.PI * 2;
      gallery.dataset.rotation = currentVehicle.rotation.y.toFixed(3);
    }
    renderer.render(scene, camera);
    animationFrame = window.requestAnimationFrame(animate);
  }

  function onPointerDown(event) {
    if (!currentVehicle || event.button > 0) return;
    dragging = true;
    lastPointerX = event.clientX;
    stage.classList.add("is-dragging");
    stage.setPointerCapture?.(event.pointerId);
  }

  function onPointerMove(event) {
    if (!dragging || !currentVehicle) return;
    const delta = event.clientX - lastPointerX;
    lastPointerX = event.clientX;
    currentVehicle.rotation.y += delta * 0.009;
    gallery.dataset.rotation = currentVehicle.rotation.y.toFixed(3);
  }

  function onPointerUp(event) {
    if (!dragging) return;
    dragging = false;
    stage.classList.remove("is-dragging");
    if (stage.hasPointerCapture?.(event.pointerId)) stage.releasePointerCapture(event.pointerId);
  }

  function handleContextLost(event) {
    event.preventDefault();
    fallbackOnly = true;
    removeCurrentVehicle();
    disposeRenderer();
    setPngFallback("PNG önizleme · WebGL duraklatıldı");
  }

  function disposeRenderer() {
    if (!renderer) return;
    const canvas = renderer.domElement;
    canvas.removeEventListener("webglcontextlost", handleContextLost);
    renderer.dispose();
    renderer.forceContextLoss?.();
    canvas.remove();
    renderer = null;
    scene = null;
    camera = null;
  }

  function destroy() {
    if (disposed) return;
    disposed = true;
    loadSequence += 1;
    cancelModelRequest();
    if (animationFrame) window.cancelAnimationFrame(animationFrame);
    resizeObserver?.disconnect();
    screenObserver?.disconnect();
    removeCurrentVehicle();
    disposeRenderer();
    stage.removeEventListener("pointerdown", onPointerDown);
    stage.removeEventListener("pointermove", onPointerMove);
    stage.removeEventListener("pointerup", onPointerUp);
    stage.removeEventListener("pointercancel", onPointerUp);
    app?.classList.remove("showroom-open");
    gallery.dataset.state = "disposed";
  }

  stage.addEventListener("pointerdown", onPointerDown);
  stage.addEventListener("pointermove", onPointerMove);
  stage.addEventListener("pointerup", onPointerUp);
  stage.addEventListener("pointercancel", onPointerUp);
  cardGrid.addEventListener("click", () => window.setTimeout(selectCurrentFromGame, 0));
  if (window.ResizeObserver) {
    resizeObserver = new ResizeObserver(resizeRenderer);
    resizeObserver.observe(stage);
  } else {
    window.addEventListener("resize", resizeRenderer);
  }
  screenObserver = new MutationObserver(() => {
    if (document.getElementById("veilStart")?.classList.contains("hidden")) destroy();
  });
  screenObserver.observe(document.getElementById("veilStart"), { attributes: true, attributeFilter: ["class"] });

  if (initializeRenderer()) {
    animationFrame = window.requestAnimationFrame(animate);
    selectCurrentFromGame();
  } else {
    selectCurrentFromGame();
  }
})();
