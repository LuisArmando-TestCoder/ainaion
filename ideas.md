# Ideas

Ideas O wants to keep for later. Nothing here is being built yet.

## Shared portals in multiplayer
Today portals live only in one browser and the multiplayer messages don't carry them. Idea: the server shares each portal's two ends with everyone nearby, so another player can step through a portal you opened, and you see them pass through its window, half on each side.

## Speaking with words from the book
Players talk without a chat box, using emojis and a chosen set of Interlingua words in their book.
- Hovering a word lights it in golden, volumetric light, as if pressing a letter.
- Clicking makes it shine brightest and fly out of the book.
- The word appears, glowing, in front of the player who reads it.

## One material workflow for every texture in the universe
Apply the workflow used for the giants, the grass and the dew to all textures.
- Similar materials share the same central layers.
- Diverse fractal ones stay separate.
- Everything sits in nested folders, from the general down to the specific.
- Every new texture from now on follows this workflow too.
- In O's words: "same technique no geometry triangles". Not confirmed what it means: either use the same approach for the shapes too, or draw the detail without adding triangles.
- First, search which geometries and textures have not gone through the workflow yet, and list them.
- In each workflow references can be asked but proactivity for procedural layering is applauded, preferred aesthetics lie on the blindingly heavenly stunning spectrum, yet cohesive within local contextual ambient sentiment
- work on macro, for all textures, next is soil universally
- for giants skill, for subsequent layering, prior ones should be fed incrementally, the first is the immediate parent layer and so on, they can be picked at will for which the coloring calculation can be local context aware, and so zoom in results is seamless, cheapest performance (just a shader calculation), fractal, and the best quality (as we are now seeing texture as groups of shader layers stacked)

### How the layers feed each other
I think it's the right next step for the giants skill. Right now each layer mostly invents its own detail, so zooming in can jump or drift in colour. If each layer reads its parent, the fine detail stays consistent with the layer above it, and zooming in feels like looking closer instead of swapping textures. That's how real materials behave: a soil grain's colour comes from the clod it sits in.

A few cautions:

- Cost. Each layer has to recompute its parents, so a deep stack runs every layer above it. Keep it cheap by passing down one or two summary values (colour, height, normal) rather than whole layers, and stop computing layers that are smaller than a pixel.
- Let children drift a little. If every child copies its parent too closely, the close-up looks like a blurry, scaled-up version of the far view. Each layer still needs its own variation.
- Define one shared input. "Picked at will" needs a clear contract for what a layer can read from its parents, so every material builds on the same thing. It also fits your rule of one central system per element.

Soil is a good first test, because it naturally goes from field to clods to grains.

instead recomputing, can we make the compute pipeline like completely parallel

Yes, mostly. The GPU already runs every pixel in parallel. The chain is only inside each pixel, where a layer has to wait for its parent. The way to break that chain is to store the layers instead of recomputing them:

- Bake each layer once into a small texture with a compute pass, in rings centred on the camera (coarse layers cover a wide area, fine layers a small one). Those textures only update when the camera moves into new ground.
- Children just read the parent's texture. That's one cheap lookup, so every layer for every pixel runs in parallel, and the final shader stacks them.
- The parent texture is low resolution, so this doesn't use much memory. It's the same clipmap idea big terrain engines use.

The trade-off is a little memory and a short refill when the camera jumps far, in exchange for near-constant cost however deep the stack goes. I'd add it to the giants skill as the standard way layers talk to each other, and test it on soil first.

## What is the perfect life for a hippie?
- house by the lake chilling (sitting in a chair just looking at the landscape move and animales be with a drink of gas water)
- plant crops and nurture (learn about botanics) (flowers, medicinal, eatable)
- sell some of them to neighbors in farmers market (to buy more material)
- meet new neighbors (carve a gift and bring it)
- maintain healthy relationships with beings (caress animals and people)
- feed animals and cook for people (learn recipes for either)
- rescue animals and get them to grow and go back to nature or give back to parents (nurture them and see them heal)
- play music with friends or by oneself (just like the last of us)
- maintain healthy relationship with spouse by doing stuff together or helping them in their adventures (this one has their own wants and ideosincracies)
- search for rare materials through heaven and earth to multiply
- your power is to multiply compounds, so once in your hand, unless you waste it, if you decide to multiply it, it won't run out
- building "redstone" systems to automate certain supply cycles, can bring mechanics from factorio

The prior-mentioned mechanics or new mechanics can be disguised for degrade purposes. Something like this is a cozy game, so this is about something post-coziness. We could bring mechanics from Estadio Bali y Garden of Life Acoustic Simulator for Nintendo and definitely Animal Crossing.

The games meant are Stardew Valley ("Estadio Bali") and Garden Life: A Cozy Simulator ("Garden of Life Acoustic Simulator").

The only thing to note for the Garden of Life is that you start from the ground up in a horrible place, and you have to make it much more beautiful. Instead, we can just have an empty, beautiful place from the beginning.

Something else to note is that the different elements that have their different bars, if you must say that, shall not be too needy. It shouldn't be something that takes all your life away, just something that fills in player's time, not in game world's time, like a comfortable thing approach every time, and it's nurturing or caring.

And as it is a game, when something is depleted (let's say a bar), then it doesn't give fruits anymore, but it shouldn't have to die. It doesn't need to die. It just stays silent and fruitless for decorative elements. In this case, I would say more than fruit. They don't need anything else.

This would mean that all animals would be interactive with the protagonist. They would react to him, they would escape, and you could lure them. They would have different personalities, but what defines a personality is different knobs of reactivity: how reactive are they to certain stimuli? In the indirect but unbounded interaction of those reactions, a personality would emerge, just like in Minecraft: you could name a being, and you could see its name tag.

But I don't believe in pets. I believe in people, in beings that accompany other beings.

## One anatomy engine for every being
I saw the way the character moves with really well-made rigging, with the rig it has, with a hand grasp, with the compensatory measures for maintaining the center of gravity, whatever the style of body had, and, if necessary, intervening in the 3D model vertices and intervening in the rig in making a hybrid between:

- ground-touching limbs
- inverse kinematics
- center-of-gravity compensatory limp balancing
- non-ground-touching limp balancing
- omni-angle leaning
- rotor
- joint rotational locks
- joint springs as well
- joint physics-based springs
- realistic body weight interacting with gravitational pull
- rotational joint dragging on independent joint rotations

Meaning, for instance, if I move my neck but I reached my limit, then the available joints connected to it will help the rotation until we get to the maximum, if needed, and not go further than that.

- ragdolling physics on coli, on different levels of collisions
- wall or wall vertical grasping
- vertical climbing resistance till falling
- movement disruption of ground-touching limbs
- the notion of tripping up on terrain

As I said, taking the inverse kinematics and making it more hybrid towards physics-based. Mat motion and texture interacting with the shape of the body, for instance, on water, when a body is entering water. If we take all of these, we really need to make a big, big population. We put all these movements, as we said, in the technique of putting it all in a texture and taking the change from a specific pixel for a specific being's position, and then on the interactions of the world, the world interacting with that being. For path finding, first, what we found in a video was baking the possible paths based on several outer vertices of geometries of static body geometry. Only for static bodies. If we put all of that together into a shared system and centralized one, we could have an actual amazing starting point for making not only animals. in multiplayer, but any further down the line, a type of agnostic anatomy handling engine, from which some could be driven by, just like characters are driven by controls, and some others by impulses, almost as if there were these electrical impulses.

For independent beings that do use these electrical impulses, these electrical impulses could be really primitive types of events, or we could put it all in a matrix that fits the same texture for the population we are looking at on the bounded section of baked, or of whatever perimeter of baked paths.

Then we could start making this notion of DNA that doesn't drive the shape of the being, but more the personality of it and its own very own idiosyncrasies. If we take maybe one of the positions, let's say that this texture has an alpha, so it's from 0 to 1. If we take that floating number and we put it on a quaternion, we could put it in a three-dimensional position that would reflect a personality. That could hyper-optimize the creation of believable societies with internal, independent beings.

We could take this one, and, like the other ideas regarding textures and geometry, we could apply them for rig animations on all beings of the universe and upcoming ones. And what I think about, let's say, jellyfishes: their rig could be really simple, as it is. It doesn't need one for all these strands, so everything else, everything hanging, can be calculated.

Calculations do not need to be that precise a floating number, because we could use the same technique that we are using for textures and geometry regarding the distance from the camera. That basically states the precision of movements: the farther we are, the less precise a rig can be and an animation can be, so we can spare on that.

inverse kinematics is causing body repositions, making feet kinematics to micro reposition to help maintaining center of gravity of the hip, and apply this to rig animations skill

## Trees to caress and deer made of light
- caressing trees
- deers made of light at night and dusk, fade into particles at dawn, and noon, can start to be seen only through godrays

## Four zoom workflows: texture, geometry, rigging, collision
For collision boxes. Same thing for the technique we are using to segment parts in perimeters and based on the distance from the camera: make stuff more precise. We could make collision boxes that can be several layerings with mathematical functions for 3D geometry. That will increasingly become more precise the closer it is to the camera and/or the player is near to the object. That's a note for later. This would be another thing.

We have to pack each of these in different workflows, but this is an idea for later. We have the giant skill, which is basically just for textures. We will have a giant skill, but for geometry. We will have a giant skill, but for rigging, and we have a giant skill, but for collision boxes. You know how my logic is working: instead of creating stuff out of stored elements, what we store is the mathematical functions that describe it, just like we do with shaders. In this case, for rigging, for collision objects with several layerings, or in a layering of how it transforms on zooming, how it gets more precise in texture, rig, and geometry as well.

## The look of the forest
- examine Firewatch game for aesthetics on forest
- specifically for mountain atmosphere distant fog and colors, as per night and day can be stylized as such, later on
