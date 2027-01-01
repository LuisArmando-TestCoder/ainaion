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

## Procedural people and cities
I'm having a hunch. I know, I think, entirely procedural settings with entirely procedural people coming up, all of them having a realistic life, realistic routines, all with realistic interactions, is cheapest and completely possible, attainable. A completely procedural skyscraper city is completely possible, for instance, if I think about stuff from a procedural manner, based on where I am, what I should see, and everywhere I see.

There is graceful degradation, and everything has the graceful degradation. The way I'm saying it is that we use the techniques of textures for keeping track of stuff going on, and where we look, that's where stuff should be calculated based on the current state. Where we interact, that's where little dots of the textures are captured into our memory until they reach reset points.

For instance, if someone wrecks a car, or if someone meets an NPC, and the NPC gets to sleep at the right time (when it wakes up at its normal time after a normal cycle, because you could wait one cycle for this NPC to adjust), then it gets back to the same routine. Then you could have, in a way, realistic living beings, all procedural.

No, no, you're not understanding routines. Routines can be expressed with colors in the texture and the transformation of them when one looks at them in the already baked quadrant they are in, and when one looks at what is passing through the quadrant.

Then the stuff is calculated where you look, and the calculation is that this color is for a baker with these specific configurations. It can be a stack of textures, and this person is in this position if you normalize it on a map.

By calculating it with it being looked at in a quadrant, putting it out of collisions, you calculate the position it should be at and stuff it is interacting with. You will be calculating interactions only on the quadrant that you're looking at, and you could make some interactions gracefully degraded, making them not bunch against each other with signed distance fields of each other's elements being looked at and calculated.

Signed distance fields have a specific resolution, so the resolution of those signed distance fields can be increased, but not as the closer you are, and decrease gracefully the longer you look at that. We could use fog, so we don't look very far and we see something that doesn't make sense.

Bakers can be. There could be a mapping, of course, and we would have a mapping. As stuff is being calculated, stuff would fall into that mapping.

Some textures can move, can transform. Textures have four values per pixel, which is RGBA. Let's say the personality number that represents the position in a quaternion can be an expression of a position in a three-dimensional map. That as well: if you project onto 2D and then 1D, and then you use that to place it on the map, there would be a sort of quantization snap to some elements of this map.

For elements that need to be constant, like the elements of the map, like the profession, or the race, or the clothes, there are several textures as well. This would fall into one of them, but A is a normalized element, as normal, right? You have this floating number.

What I'm thinking is that positions can be in an ever-changing texture, just like we saw in a video earlier, but the roles of each can be fit. What the A of the alpha is can be fit into the texture, so the texture changes a certain way per property in the mapping, hence the mapping itself.

We could sort of calculate how these colors should change over time and not just over time, but over the index of the element itself. We could use a sort of Perlin noise, so every person, even if they have similar characteristics, can have their own different, non-colliding life.

We could place each of them where they live in the same. Use the texture of all the houses available, or, well, in a way, you could say houses, but there as well, rooms that you can sleep on, as a texture. You can have that as well.

They are calculated where they should be coming from. When you look at a certain place, you would look at the calculation of what should be there at that time. If you interact with something in it, then there would be a calculation of what specific element you are interacting with. It gets captured momentarily once a cycle continues.

Even if you look out of there, the person, this element's position or this element's state, it snaps back to where it should be at the time and remains. Having that captured, when you look at other places, that would influence the fading: localized, a degradable butterfly effect that that would cause, but it's just a calculation.

Once the cycle of this element is due +1, then everything would go back to normal. This, of course, makes sense for worlds where everything remains and there are no permanent changes, or permanent state changes, such as death. Or you would have to intervene in the saved texture and save that text, that change in the world, of course, which is something attainable, and then you could have permanent changes.

Yeah, we would just add more to all the list of mappings. We would have several files that are just literal modules that can aggregate into the mapping. We could make this in a really sorted, recursively folder-ordered way, if we wanted, and in a categorized manner as well.

Inside each of the folders, for each of the categories of stuff or of mappings, we could have this recursive structure, if we wanted, that can be a categorically recursive tree (in the sense of making different mappings for different things to snap onto).

Some of the underlying rules of that engine would be for stuff to be placed at Snapnet, where something accepts it and something else accepts it. There are walls, tables, streets, sidewalks, and a stove. There are objects, and there are mappings that have lists inside of the mappings, with mappings inside. In these mappings inside, they can have lists of mapping IDs that they accept.

Instead of mapping IDs, another mapping, in which there could be a map ID, how the thing that is accepted interacts with it, and the limits of it, as well inside the parent mapping. Now we have three levels of mapping in this: set, aggregating, and file.

In the middle mapping, we could have stuff like the mappings of textures, rigs, collision, bounding boxes, animations, and all that, some with even inner mappings for different graceful degradation layering. We could do all these in the most ordered way for it to be the most scalable.

I'm thinking something else because this works perfectly for an infinite city, right, or an infinite biome with stuff, or an infinite whatever. It's just one kind that you can aggregate into. What happens when you want several biomes? You would need a way to do the same, but in a tree structure, and have a way to describe how elements are computed and calculated into each other.

Let's say I have a biome that's my city. Around, I have all the biomes. With the calculation, there are calculations in which there are blendings with one another. All of them can be placed in the other higher-order mapping. Now we have three super mappings stacked into one another. All these biomes can describe a whole planet, and then these three super mappings can be inside of a fourth super mapping that can describe a set of planets or celestial objects.

Celestial objects exist in relationship to each other for gravitational relationships, in a way, and those in themselves, those clusters of celestial objects. We are augmenting the amount of super mappings inside of one another. Live can live in clusters of clusters, which we could call galaxies, which in themselves can also be other super mappings, then can be clusters of these clusters. These clusters are at a very high, absurdly high level of clustering, and now we have clusters of galaxies.

We expand a bit more, and now we can do that. If we put the clusters that are the groups of galaxies, we can make a whole universe, everything completely calculated. The whole thing is that this would not work just like No Man's Sky works, like everything is procedurally generated. Instead, everything would actually be procedurally regenerated, of course, but everything would snap into our available options of mappings: inside of mappings, inside of mappings, inside of mappings, inside of mappings, inside of mappings, inside of mappings, inside of mappings, inside of mappings. The more, the increasingly higher variety of the elements that we put in mappings, the more we could see a much more diverse existence.

Something that we could take from this is that, if you remember, I said that some mappings could have mappings of the relationships with the IDs of other mappings. What if a mapping is exactly the same type as another mapping, and they can interact exactly the same way? Then we could actually just need IDs of types. That does not mean that we could not have, as well, in parallel, IDs of singular mappings for interactions to be calculated.

I am thinking of something else crazy. In this case, if we have a tree of mappings, then we would have to decouple a whole tree to place it into one another, creating a bunch of sometimes unnecessary copy and paste. Something I'm thinking is that, instead of tree-like, they could be ID-wise folder structures, like a list or just a non-recursive atomic design. This means there would be a place in which we would say, "These are all the possible objects." Let's say candles, beds, and stuff. That's level 0, and we would start from the ground up.

- Level 1 is where these things are grouped: rooms, houses, some kinds of one-room buildings.
- We increase the level, and we have entire buildings in themselves.
- We increase the level, and we have entire cities.
- We increase the level on another horizontal folder, and now we have entire biomes.

They don't have to be called as such, as in "what is a city" and "what is a biome." There's just the index number of what's there, and the specific mapping files can actually have their descriptive names, but for the folders, just not a categorization. If we increase the index enough, we will reach:

- planet
- solar system
- galaxy
- galaxy cluster
- universe

Then we could go to multiverse, because if, for whatever reason, we wanted to go to a multiverse, then that way, we would not be strained. The only thing that would declare the children would be the parents, and we would read from the latest index and calculate from the latest index to the first index in that way. With this hypothetical engine, in that way, we could even create multiverses or omniverses if we wanted even. There is no limit, and we could do it in the cheapest of ways. The more we create specific stuff, the more we can reuse some parts, and the easier it becomes to create even more stuff.

I'm thinking about something else. Do you remember how I said that, on the giant scale, the parent can influence the children? I think that the textures of the lowest levels can be influenced by the higher levels sequentially, just like we said with the parents. The exact same city does not appear copied and pasted into a planet of a different universe, so everything is, in a way, completely unique.

I see a problem here. You remember when we said that we could pre-bake some calculations? There was this video in which we said that, in order for baking path finding, you could bake it into an algorithm first, but if we do that, then baking the whole world or the whole omniverse would be just too much: baking where stuff should go and whatnot. What I'm thinking is that the bakings could go inside the mappings as they are observed. More than the bakings, it is actually just an observation.

We literally could start from specific objects, the level 0, because starting from a parent, the system unambitioning is one where you could have children first and then add parents if wanted.

as dreams.md grows and new emergent requiremnts expansions for our omni agnostic rendering system experiences needs for added configurability, we will proportionately expand

once all is perfect, we are porting it into my 3d library, with docs for LLMs

llm docs writing style

- objective
- context
- diverse example
- constraints

the whole architecture should be easy to explore
