function switchAnimation(animationManager, name, fadeDuration) {
	if (animationManager) {
		animationManager.play(name, fadeDuration);
	}
}

//#region GROUPS: AnimationObjectGroup handling
// NB: Keep your own reference lists
// const idleTrinkets = new Set(); // Set is good for easy add/remove
function addToGroup(group, set, obj) {
	group.add(obj);
	set.add(obj);
}

function removeFromGroup(group, set, obj) {
	group.remove(obj);
	set.delete(obj);
}

function moveToGroup(fromGroup, fromSet, toGroup, toSet, obj) {
	fromGroup.uncache(obj);
	fromSet.delete(obj);
	toGroup.add(obj);
	toSet.add(obj);
}

function moveAll(fromGroup, fromSet, toGroup, toSet) {
	fromSet.forEach(obj => {
		fromGroup.uncache(obj);
		toGroup.add(obj);
		toSet.add(obj);
	});
	fromSet.clear();
}
//#endregion GROUPS

class AnimationManager {
	constructor(mixer, animations) {
		this.mixer = mixer;
		this.actions = {};
		this.activeAction = null;

		animations.forEach((clip) => {
			this.actions[clip.name] = mixer.clipAction(clip);
			this.actions[clip.name].clampWhenFinished = true;
		});
	}

	play(name, fadeDuration = 0.5) {
		if (this.activeAction && this.activeAction._clip.name == name)
			return;

		const newAction = this.actions[name];

		if (undefined == newAction) {
			console.log('AnimationManager.play(', name, '): animation undefined.');
			return;
		}

		//if (this.activeAction === newAction) return;
		if (null != this.activeAction)
			this.activeAction.stop();

		newAction.reset();
		newAction.play();

		if (this.activeAction && fadeDuration > 0) {
			this.activeAction.crossFadeTo(newAction, fadeDuration, true);
		}

		this.activeAction = newAction;
	}

	stop() {
		if (this.activeAction) {
			this.activeAction.stop();
			this.activeAction = null;
		}
	}

	setTimeScale(speed = 1) {
		if (this.activeAction) {
			this.activeAction.timeScale = speed;
		}
	}
}