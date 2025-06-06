// Terrain generation and management module
class TerrainGenerator {
    constructor(scene, world) {
        this.scene = scene;
        this.world = world;
        this.terrain = [];
    }

    static generateTerrainData(levelNum) {
        const segments = 50 + levelNum * 2;
        const data = [];
        const chunkLength = 80; // Larger chunks
        
        for (let i = 0; i < segments; i++) {
            const progress = i / segments;
            const difficulty = Math.min(levelNum * 0.1, 5);
            
            // Create downhill slope with obstacles, adjusted for longer chunks
            const height = Math.sin(progress * Math.PI * 4) * difficulty + 
                          Math.random() * difficulty - progress * 40;
            
            const width = 100 + Math.random() * 50; // Much wider terrain
            const obstacles = [];
            
            // Add random obstacles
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
        
        // Add portal at the end
        data[data.length - 1].portal = true;
        
        return data;
    }

    async createTerrain(terrainData) {
        // Clear existing terrain
        this.terrain.forEach(obj => {
            this.scene.remove(obj.mesh);
            if (obj.body) this.world.remove(obj.body);
        });
        this.terrain = [];

        if (!terrainData || terrainData.length === 0) return;

        // Dynamically determine chunk length to support old and new levels
        const chunkLength = terrainData.length > 1 ? terrainData[1].z - terrainData[0].z : 80;
        
        terrainData.forEach((segment, i) => {
            // Ground segment
            const geometry = new THREE.BoxGeometry(segment.width, 2, chunkLength);
            const material = new THREE.MeshLambertMaterial({ 
                color: i % 2 === 0 ? 0xffffff : 0xf0f0f0 
            });
            const mesh = new THREE.Mesh(geometry, material);
            mesh.position.set(0, segment.height, segment.z);
            mesh.receiveShadow = true;
            this.scene.add(mesh);
            
            // Physics body
            const shape = new CANNON.Box(new CANNON.Vec3(segment.width / 2, 1, chunkLength / 2));
            const body = new CANNON.Body({ mass: 0 });
            body.addShape(shape);
            body.position.set(0, segment.height, segment.z);
            this.world.add(body);
            
            this.terrain.push({ mesh, body });
            
            // Add obstacles
            segment.obstacles.forEach(obstacle => {
                this.createObstacle(obstacle, segment.height + 1);
            });
            
            // Add portal
            if (segment.portal) {
                this.createPortal(0, segment.height + 5, segment.z);
            }
        });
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
        
        // Physics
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
        
        // Add glow effect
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