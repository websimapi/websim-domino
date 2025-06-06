// Main entry point
let game;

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

// Global functions for HTML event handlers
async function startGame() {
    await game.startGame();
}

function resumeGame() {
    game.resumeGame();
}

async function viewRecords() {
    await game.databaseManager.viewRecords();
}

function restartLevel() {
    game.restartLevel();
}

// Initialize when page loads
window.addEventListener('load', async () => {
    game = new GameManager();
    await game.init();
});