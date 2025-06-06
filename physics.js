// Physics and player management module
class PhysicsManager {
    constructor(scene, world) {
        this.scene = scene;
        this.world = world;
        this.player = null;
        this.playerBody = null;
    }

    createPlayer() {
        // Player visual
        const geometry = new THREE.BoxGeometry(2, 0.5, 4);
        const material = new THREE.MeshLambertMaterial({ color: 0xff4444 });
        this.player = new THREE.Mesh(geometry, material);
        this.player.position.set(0, 5, 0);
        this.player.castShadow = true;
        this.scene.add(this.player);
        
        // Player physics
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
        if (!gameState.started || gameState.paused) return;
        
        const force = new CANNON.Vec3();
        const speed = 15 * gameState.speedMultiplier;
        
        const joystickData = joystick ? joystick.get() : null;
        const joystickDirection = joystickData ? joystickData.direction : null;

        // Handle input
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
        
        // Brake
        if (keys['Space']) {
            this.playerBody.velocity.scale(0.9, this.playerBody.velocity);
        }
        
        // Apply force
        this.playerBody.applyImpulse(force, this.playerBody.position);
        
        // Cap the velocity to prevent excessive speed
        const maxVelocity = 60; // Cannon.js units (m/s). Approx 216 km/h.
        if (this.playerBody.velocity.lengthSquared() > maxVelocity * maxVelocity) {
            this.playerBody.velocity.normalize();
            this.playerBody.velocity.scale(maxVelocity, this.playerBody.velocity);
        }
        
        // Update player mesh position
        this.player.position.copy(this.playerBody.position);
        this.player.quaternion.copy(this.playerBody.quaternion);
        
        // Calculate speed
        gameState.speed = this.playerBody.velocity.length() * 3.6; // Convert to km/h
        
        return this.player.position;
    }

    resetPlayerPosition() {
        this.playerBody.position.set(0, 5, 0);
        this.playerBody.velocity.set(0, 0, 0);
    }

    checkPortalCollision(terrain) {
        const playerPos = this.player.position;
        let collided = false;
        
        terrain.forEach(item => {
            if (item.mesh && item.mesh.userData.isPortal) {
                const distance = playerPos.distanceTo(item.mesh.position);
                if (distance < 5) {
                    collided = true;
                }
            }
        });
        
        return collided;
    }
}