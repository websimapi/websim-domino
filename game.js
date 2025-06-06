// Main game logic module
class GameManager {
    constructor() {
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.world = null;
        
        this.databaseManager = new DatabaseManager();
        this.physicsManager = null;
        this.terrainGenerator = null;
        this.uiManager = new UIManager();
        
        this.gameState = {
            level: 1,
            speed: 0,
            time: 0,
            paused: false,
            started: false,
            completed: false,
            prestige: 0,
            speedMultiplier: 1
        };
        
        this.keys = {};
    }

    async init() {
        // Scene setup
        this.scene = new THREE.Scene();
        this.scene.fog = new THREE.Fog(0x87CEEB, 1, 1000);
        
        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 2000);
        this.camera.position.set(0, 15, -20);
        
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setClearColor(0x87CEEB);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        document.getElementById('gameContainer').appendChild(this.renderer.domElement);
        
        // Physics world
        this.world = new CANNON.World();
        this.world.gravity.set(0, -40, 0);
        this.world.broadphase = new CANNON.NaiveBroadphase();
        
        // Initialize managers
        this.physicsManager = new PhysicsManager(this.scene, this.world);
        this.terrainGenerator = new TerrainGenerator(this.scene, this.world);
        
        // Lighting
        const ambientLight = new THREE.AmbientLight(0x404040, 0.6);
        this.scene.add(ambientLight);
        
        const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
        directionalLight.position.set(100, 100, 50);
        directionalLight.castShadow = true;
        directionalLight.shadow.mapSize.width = 2048;
        directionalLight.shadow.mapSize.height = 2048;
        this.scene.add(directionalLight);
        
        // Event listeners
        this.setupEventListeners();
        
        // Start render loop
        this.animate();
    }

    async startGame() {
        this.uiManager.hideStartScreen();
        this.gameState.time = 0;
        
        await this.loadLevel(this.gameState.level);
        this.physicsManager.createPlayer();
        
        this.gameState.started = true;
        
        // Hide level info after 3 seconds
        setTimeout(() => {
            this.uiManager.hideLevelInfo();
        }, 3000);
    }

    async loadLevel(levelNum) {
        const levelData = await this.databaseManager.loadLevel(levelNum);
        
        if (levelNum > 1000) {
            this.gameState.prestige = levelNum - 1000;
            this.gameState.speedMultiplier = 1 + this.gameState.prestige;
        } else {
            this.gameState.prestige = 0;
            this.gameState.speedMultiplier = 1;
        }
        
        if (!levelData && levelNum > 1000) {
            console.error("Could not load level 1 for prestige mode.");
            this.uiManager.showLevelInfo();
            document.getElementById('levelInfo').innerHTML = `
                <div>Error: Level 1 data not found!</div>
                <div>Please complete Level 1 once to enable prestige mode.</div>
            `;
            return;
        }
        
        if (levelData) {
            await this.terrainGenerator.createTerrain(levelData.terrain_data);
        }
        
        this.uiManager.updateLevelInfo(this.gameState);
    }

    async completeLevel() {
        if (this.gameState.completed) return;
        this.gameState.completed = true;
        
        // Save record
        await this.databaseManager.saveRecord(this.gameState.level, this.gameState.time);
        
        // Show completion message
        this.uiManager.showLevelComplete(this.gameState.level, this.gameState.time);
        
        // Load next level
        setTimeout(async () => {
            this.gameState.level++;
            this.gameState.time = 0;
            this.gameState.completed = false;
            await this.loadLevel(this.gameState.level);
            
            // Reset player position
            this.physicsManager.resetPlayerPosition();
            
            this.uiManager.hideLevelInfo();
        }, 2000);
    }

    pauseGame() {
        this.gameState.paused = !this.gameState.paused;
        if (this.gameState.paused) {
            this.uiManager.showPauseMenu();
        } else {
            this.uiManager.hidePauseMenu();
            this.databaseManager.stopRecordsSubscription();
        }
    }

    resumeGame() {
        this.gameState.paused = false;
        this.uiManager.hidePauseMenu();
        this.databaseManager.stopRecordsSubscription();
    }

    restartLevel() {
        this.gameState.time = 0;
        this.gameState.completed = false;
        this.physicsManager.resetPlayerPosition();
        this.resumeGame();
    }

    setupEventListeners() {
        // Keyboard
        window.addEventListener('keydown', (e) => {
            this.keys[e.code] = true;
            if (e.code === 'KeyP') this.pauseGame();
        });
        
        window.addEventListener('keyup', (e) => {
            this.keys[e.code] = false;
        });
        
        // Mobile joystick events
        const joystick = this.uiManager.getJoystick();
        if (joystick) {
            joystick.on('start', () => {
                // Joystick started
            });
            
            joystick.on('end', () => {
                // Joystick ended
            });
        }
        
        // Window resize
        window.addEventListener('resize', () => {
            this.camera.aspect = window.innerWidth / window.innerHeight;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(window.innerWidth, window.innerHeight);
        });
    }

    animate() {
        requestAnimationFrame(() => this.animate());
        
        if (this.gameState.started && !this.gameState.paused) {
            this.gameState.time += 0.016; // Assuming 60fps
            this.world.step(0.016);
            
            const playerPosition = this.physicsManager.updatePlayer(
                this.keys, 
                this.uiManager.getJoystick(), 
                this.gameState
            );
            
            // Update camera to follow player
            if (playerPosition) {
                this.camera.position.x = playerPosition.x;
                this.camera.position.y = playerPosition.y + 15;
                this.camera.position.z = playerPosition.z - 20;
                this.camera.lookAt(playerPosition);
            }
            
            // Check for portal collision
            if (this.physicsManager.checkPortalCollision(this.terrainGenerator.getTerrain())) {
                this.completeLevel();
            }
            
            this.uiManager.updateUI(this.gameState);
        }
        
        this.renderer.render(this.scene, this.camera);
    }
}

class DatabaseManager {
    constructor() {
        this.room = new WebsimSocket();
    }

    async loadLevel(levelNum) {
        let levelData;
        
        if (levelNum > 1000) {
            const level1Records = this.room.collection('level').filter({ level_number: 1 }).getList();
            levelData = level1Records.find(l => l.level_number === 1);
        } else {
            const levels = this.room.collection('level').filter({ level_number: levelNum }).getList();
            levelData = levels.find(l => l.level_number === levelNum);
        }
        
        if (!levelData && levelNum <= 1000) {
            levelData = await this.generateLevel(levelNum);
        }
        
        return levelData;
    }

    async generateLevel(levelNum) {
        const terrainData = this.generateTerrainData(levelNum);
        
        const levelData = await this.room.collection('level').create({
            level_number: levelNum,
            terrain_data: terrainData,
            difficulty: Math.min(levelNum * 0.1, 10)
        });
        
        return levelData;
    }

    generateTerrainData(levelNum) {
        const segments = 50 + levelNum * 2;
        const data = [];
        const chunkLength = 80; // Larger chunks
        
        for (let i = 0; i < segments; i++) {
            const progress = i / segments;
            const difficulty = Math.min(levelNum * 0.1, 5);
            
            const height = Math.sin(progress * Math.PI * 4) * difficulty + 
                          Math.random() * difficulty - progress * 40;
            
            const width = 100 + Math.random() * 50; // Much wider terrain
            const obstacles = [];
            
            if (Math.random() < 0.3 + difficulty * 0.1) {
                obstacles.push({
                    x: (Math.random() - 0.5) * width * 0.8,
                    z: i * chunkLength,
                    type: Math.random() > 0.5 ? 'rock' : 'tree'
                });
            }
            
            data.push({
                height,
                width,
                obstacles,
                z: i * chunkLength
            });
        }
        
        data[data.length - 1].portal = true;
        
        return data;
    }

    async saveRecord(level, time) {
        const currentUser = await window.websim.getCurrentUser();
        if (!currentUser || !currentUser.username) return;

        const collection = this.room.collection('speedrun_record_v1');
        const myRecordsForLevel = collection.filter({
            username: currentUser.username,
            level_number: level
        }).getList();

        if (myRecordsForLevel.length > 0) {
            myRecordsForLevel.sort((a,b) => a.time - b.time);
            const bestRecord = myRecordsForLevel[0];

            if (time < bestRecord.time) {
                await collection.update(bestRecord.id, { time: time });
                for (let i = 1; i < myRecordsForLevel.length; i++) {
                    await collection.delete(myRecordsForLevel[i].id);
                }
            }
        } else {
            await collection.create({
                level_number: level,
                time: time,
            });
        }
    }

    stopRecordsSubscription() {
        if (this.recordsUnsubscribe) {
            this.recordsUnsubscribe();
            this.recordsUnsubscribe = null;
            document.getElementById('recordsList').innerHTML = '';
        }
    }
}

class PhysicsManager {
    constructor(scene, world) {
        this.scene = scene;
        this.world = world;
        this.player = null;
        this.playerBody = null;
    }

    createPlayer() {
        const geometry = new THREE.BoxGeometry(2, 0.5, 4);
        const material = new THREE.MeshLambertMaterial({ color: 0xff4444 });
        this.player = new THREE.Mesh(geometry, material);
        this.player.position.set(0, 5, 0);
        this.player.castShadow = true;
        this.scene.add(this.player);
        
        const shape = new CANNON.Box(new CANNON.Vec3(1, 0.25, 2));
        this.playerBody = new CANNON.Body({ mass: 1 });
        this.playerBody.addShape(shape);
        this.playerBody.position.set(0, 5, 0);
        this.playerBody.material = new CANNON.Material();
        this.playerBody.material.friction = 0.1;
        this.playerBody.material.restitution = 0.3;
        this.world.add(this.playerBody);
    }

    updatePlayer(keys, joystick, gameState) {
        if (!gameState.started || gameState.paused) return null;
        
        const force = new CANNON.Vec3();
        const speed = 15 * gameState.speedMultiplier;
        
        const joystickData = joystick ? joystick.get() : null;
        const joystickDirection = joystickData ? joystickData.direction : null;

        if (keys['KeyW'] || keys['ArrowUp'] || (joystickDirection && joystickDirection.y === 'up')) {
            force.z += speed;
        }
        if (keys['KeyS'] || keys['ArrowDown'] || (joystickDirection && joystickDirection.y === 'down')) {
            force.z -= speed;
        }
        if (keys['KeyA'] || keys['ArrowLeft'] || (joystickDirection && joystickDirection.x === 'left')) {
            force.x -= speed;
        }
        if (keys['KeyD'] || keys['ArrowRight'] || (joystickDirection && joystickDirection.x === 'right')) {
            force.x += speed;
        }
        
        if (keys['Space']) {
            this.playerBody.velocity.scale(0.9, this.playerBody.velocity);
        }
        
        this.playerBody.applyImpulse(force, this.playerBody.position);
        
        const maxVelocity = 60; 
        if (this.playerBody.velocity.lengthSquared() > maxVelocity * maxVelocity) {
            this.playerBody.velocity.normalize();
            this.playerBody.velocity.scale(maxVelocity, this.playerBody.velocity);
        }
        
        this.player.position.copy(this.playerBody.position);
        this.player.quaternion.copy(this.playerBody.quaternion);
        
        gameState.speed = this.playerBody.velocity.length() * 3.6; 
        
        return this.playerBody.position;
    }

    checkPortalCollision(terrain) {
        const playerPos = this.player.position;
        for (let i = 0; i < terrain.length; i++) {
            if (terrain[i].mesh && terrain[i].mesh.userData.isPortal) {
                const distance = playerPos.distanceTo(terrain[i].mesh.position);
                if (distance < 5) {
                    return true;
                }
            }
        }
        return false;
    }

    resetPlayerPosition() {
        this.playerBody.position.set(0, 5, 0);
        this.playerBody.velocity.set(0, 0, 0);
    }
}

class TerrainGenerator {
    constructor(scene, world) {
        this.scene = scene;
        this.world = world;
        this.terrain = [];
    }

    async createTerrain(terrainData) {
        this.clearTerrain();
        
        if (!terrainData || terrainData.length === 0) return;

        const chunkLength = terrainData.length > 1 ? terrainData[1].z - terrainData[0].z : 80;
        
        terrainData.forEach((segment, i) => {
            const geometry = new THREE.BoxGeometry(segment.width, 2, chunkLength);
            const material = new THREE.MeshLambertMaterial({ 
                color: i % 2 === 0 ? 0xffffff : 0xf0f0f0 
            });
            const mesh = new THREE.Mesh(geometry, material);
            mesh.position.set(0, segment.height, segment.z);
            mesh.receiveShadow = true;
            this.scene.add(mesh);
            
            const shape = new CANNON.Box(new CANNON.Vec3(segment.width / 2, 1, chunkLength / 2));
            const body = new CANNON.Body({ mass: 0 });
            body.addShape(shape);
            body.position.set(0, segment.height, segment.z);
            this.world.add(body);
            
            this.terrain.push({ mesh, body });
            
            segment.obstacles.forEach(obstacle => {
                this.createObstacle(obstacle, segment.height + 1);
            });
            
            if (segment.portal) {
                this.createPortal(0, segment.height + 5, segment.z);
            }
        });
    }

    clearTerrain() {
        this.terrain.forEach(obj => {
            this.scene.remove(obj.mesh);
            if (obj.body) this.world.remove(obj.body);
        });
        this.terrain = [];
    }

    createObstacle(obstacle, y) {
        let geometry, material;
        
        if (obstacle.type === 'rock') {
            geometry = new THREE.SphereGeometry(2, 8, 6);
            material = new THREE.MeshLambertMaterial({ color: 0x666666 });
        } else {
            geometry = new THREE.CylinderGeometry(0.5, 1, 8, 8);
            material = new THREE.MeshLambertMaterial({ color: 0x228B22 });
        }
        
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(obstacle.x, y, obstacle.z);
        mesh.castShadow = true;
        this.scene.add(mesh);
        
        const shape = obstacle.type === 'rock' ? 
            new CANNON.Sphere(2) : 
            new CANNON.Cylinder(0.5, 1, 8, 8);
        const body = new CANNON.Body({ mass: 0 });
        body.addShape(shape);
        body.position.set(obstacle.x, y, obstacle.z);
        this.world.add(body);
        
        this.terrain.push({ mesh, body });
    }

    createPortal(x, y, z) {
        const geometry = new THREE.RingGeometry(3, 5, 16);
        const material = new THREE.MeshBasicMaterial({ 
            color: 0x00ff88,
            transparent: true,
            opacity: 0.8,
            side: THREE.DoubleSide
        });
        const portal = new THREE.Mesh(geometry, material);
        portal.position.set(x, y, z);
        portal.userData.isPortal = true;
        this.scene.add(portal);
        
        const glowGeometry = new THREE.RingGeometry(2, 6, 16);
        const glowMaterial = new THREE.MeshBasicMaterial({
            color: 0x00ff88,
            transparent: true,
            opacity: 0.3
        });
        const glow = new THREE.Mesh(glowGeometry, glowMaterial);
        glow.position.copy(portal.position);
        this.scene.add(glow);
        
        this.terrain.push({ mesh: portal }, { mesh: glow });
    }

    getTerrain() {
        return this.terrain;
    }
}

class UIManager {
    constructor() {
        this.joystick = null;
    }

    hideStartScreen() {
        document.getElementById('startScreen').style.display = 'none';
    }

    hideLevelInfo() {
        document.getElementById('levelInfo').style.display = 'none';
    }

    showLevelInfo() {
        document.getElementById('levelInfo').style.display = 'block';
    }

    showLevelComplete(level, time) {
        document.getElementById('levelInfo').innerHTML = `
            <div>Level ${level} Complete!</div>
            <div>Time: ${time.toFixed(2)}s</div>
            <div>Loading next level...</div>
        `;
        document.getElementById('levelInfo').style.display = 'block';
    }

    updateLevelInfo(gameState) {
        const prestige = gameState.prestige > 0 ? ` (Prestige ${gameState.prestige})` : '';
        document.getElementById('levelInfo').innerHTML = `
            <div>Level ${gameState.level}${prestige}</div>
            <div>Race to the portal!</div>
        `;
    }

    showPauseMenu() {
        document.getElementById('pauseMenu').style.display = 'block';
    }

    hidePauseMenu() {
        document.getElementById('pauseMenu').style.display = 'none';
    }

    updateUI(gameState) {
        document.getElementById('speed').textContent = `Speed: ${gameState.speed.toFixed(0)} km/h`;
        document.getElementById('timer').textContent = `Time: ${gameState.time.toFixed(1)}s`;
    }

    getJoystick() {
        if (!this.joystick) {
            const joystickZone = document.createElement('div');
            joystickZone.style.cssText = `
                position: absolute;
                bottom: 50px;
                left: 50px;
                width: 150px;
                height: 150px;
                z-index: 150;
                border-radius: 50%;
                background: rgba(255,255,255,0.1);
                border: 2px solid rgba(255,255,255,0.3);
            `;
            document.body.appendChild(joystickZone);
            
            this.joystick = nipplejs.create({
                zone: joystickZone,
                mode: 'static',
                position: { left: '50%', top: '50%' },
                color: '#00ff88'
            });
        }
        return this.joystick;
    }
}

// Initialize game
const gameManager = new GameManager();
window.addEventListener('load', () => gameManager.init());