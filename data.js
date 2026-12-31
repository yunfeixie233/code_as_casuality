/* Copy and selections for the page. Clips are cut from the teasers by tools/cut.py. */
window.SITE = {
  hero: {
    gen: {
      id: "P05",
      ask: "Rotate the stick into the first block and let the blocks fall in sequence.",
      stops: [["Generate", "frozen video model"], ["Track", "SAM 3"], ["Program", "coding agent"], ["Render", "frozen video model"]],
      tags: ["First pass: the blocks stay upright", "SAM 3 tracks every object", "The program’s draft", "Rendered by the same model"],
      steps: [
        ["Rotate the stick toward the first block.", "motor.angle = a"],
        ["Simulate each impact.", "space.step(dt)"],
        ["Update the position and tilt of each block.", "poses[t, i] = (x, y, a)"]
      ]
    },
    edit: {
      id: "G20",
      ask: "Show what happens when the thrown apple hits the globe on the right.",
      stops: [["Input", "your video"], ["Track", "SAM 3"], ["Program", "coding agent"], ["Render", "frozen video model"]],
      tags: ["Input video", "SAM 3 tracks every object", "The program’s draft", "Rendered by the video model"],
      steps: [
        ["Compute the impulse at contact.", "impulse = -(1.+.35)*normal"],
        ["Change the apple’s sideways velocity.", "vx = vx0+impulse*nx-friction*nz"],
        ["Transfer some of the motion to the globe.", "omega = friction*gr/inertia"]
      ]
    }
  },

  why: {
    id: "P05",
    cards: [
      { view: "track", title: "Objects become variables", text: "SAM 3 follows every object through the clip. The program reads them as masks." },
      { view: "draft", title: "Laws become lines", text: "Contact, gravity and timing are computed, not sampled.", code: "space.step(dt)" },
      { view: "noise", title: "Only the edit is redrawn", text: "The model re-noises the pixels the program changed and keeps the rest." }
    ]
  },

  world: [
    {
      id: "laws", title: "Physical laws", text: "Gravity, buoyancy and magnetism are stated in the program, so they hold in every frame.",
      clips: [
        { id: "P19", chip: "Gravity", ask: "Release the blue block on the overhang",
          law: ["Apply gravity to the blocks.", "space.gravity = (0., 9.81)"],
          base: "The blue block stays upright. The yellow block stays balanced.",
          ours: "The blue block falls onto its side. The yellow block slips off its support." },
        { id: "R02", chip: "Buoyancy", ask: "Only the green liquid is denser than the objects",
          law: ["Update its speed as buoyancy changes.", "v += acceleration*dt"],
          base: "The object sinks in the green liquid.", ours: "It floats at the green surface." },
        { id: "S17", chip: "Magnetism", ask: "Move a magnet over a nail, copper and aluminum",
          law: ["Find the frame when the magnet lifts.", "lift = t"],
          base: "The nail stays on the table.", ours: "The nail lifts with the magnet." },
        { id: "A12", chip: "Gravity, reversed", ask: "Move the books to the ceiling one by one",
          law: ["Calculate when it reaches the ceiling.", "arrivals[i] = release[i]+duration"],
          base: "Books are still scattered above the table.", ours: "The books form one stack at the ceiling." }
      ]
    },
    {
      id: "cause", title: "Causality", text: "Change a cause and the program carries the change through to its effects.",
      clips: [
        { id: "T11", chip: "Remove the obstacle", ask: "Remove the stationary ball",
          law: ["Let the other ball keep rolling.", "x += vx*dt"],
          base: "The stationary ball should be gone.", ours: "The stationary ball is gone." },
        { id: "P07", chip: "Remove the impact", ask: "Remove the falling bottle",
          law: ["Restore the upright objects and the floor.", "result = src + weight * (plate_f[region] - src)"],
          base: "The falling bottle is still visible. The cup tips over.",
          ours: "The falling bottle is gone. The cup stays upright." },
        { id: "R01", chip: "Break the chain", ask: "Stop the domino chain at the gap",
          law: ["Tip only the dominoes before the gap.", "for j in range(n-1,-1,-1):"],
          base: "Dominoes fall beyond the gap.", ours: "The row beyond the gap stays upright." },
        { id: "T10", chip: "Change one parameter", ask: "Increase friction on the blue mallet",
          law: ["Multiply only its friction by 25.", "mu = np.array([25.0*mu0,mu0,mu0])"],
          base: "The white and blue mallets collide.", ours: "The blue mallet stops before contact." }
      ]
    },
    {
      id: "sim", title: "Motion simulation", text: "The program integrates the motion step by step. The frames follow the numbers.",
      groups: [
        { name: "Newtonian", clips: [
          { id: "P05", chip: "Chain of impacts", ask: "Tip the first block with the rotating stick",
            law: ["Simulate each impact.", "space.step(dt)"],
            base: "The blocks stay upright.", ours: "The impact tips the blocks in sequence." },
          { id: "G20", chip: "Collision", ask: "Make the apple hit the globe",
            law: ["Compute the impulse at contact.", "impulse = -(1.+.35)*normal"],
            base: "The apple rolls along the table.", ours: "The apple hits the globe and bounces back." },
          { id: "T03", chip: "Rolling to a stop", ask: "Roll a ball toward the gull",
            law: ["Calculate how quickly to slow down.", "rolling_deceleration = initial_speed / stop_time"],
            base: "The ball rolls past the gull.", ours: "The ball stops beside the gull." }
        ] },
        { name: "Lagrangian", clips: [
          { id: "T02", chip: "Bead on a rod", ask: "Slide one abacus bead",
            law: ["Calculate the bead’s next position.", "next_x = min(travel,max(driver,free))"],
            base: "The stylus points at the wrong rod. The target bead stays by the divider.",
            ours: "The tip follows the white rod. The bead slides down to its neighbor." },
          { id: "G04", chip: "Wheels on the road", ask: "Keep both motorcycle wheels on the road",
            law: ["Locate the bottom of the rear tire.", "rear_contact = ay+rear_r[t]"],
            base: "The front wheel lifts off the road.", ours: "Both wheels stay on the road." },
          { id: "G18", chip: "Fixed to a moving board", ask: "Make every dart hit the bullseye",
            law: ["Follow the board as the camera moves.", "point=A[:,:2]@anchor+A[:,2]"],
            base: "One dart lands on the outer rings.", ours: "Both dart tips are inside the bullseye." }
        ] },
        { name: "Fluid", clips: [
          { id: "P08", chip: "Overflow", ask: "Keep pouring into a full glass",
            law: ["Calculate how much spills over the rim.", "excess=np.maximum(0.,caught-capacity)"],
            base: "The tray stays dry as the glass fills.", ours: "Excess liquid spills onto the tray." },
          { id: "G16", chip: "Boiling", ask: "Bring the water around the eggs to a boil",
            law: ["Increase the rise speed as the water heats.", "rise=vy*(.20+.80*min(1.,age/5.))*(.7+.60*heat)"],
            base: "The water stays still around the eggs.", ours: "More bubbles rise as the water heats up." },
          { id: "T14", chip: "A heavier gas", ask: "Putting out candles with carbon dioxide",
            law: ["Set when each flame goes out.", "ends=[83,84,85,87,88,90]"],
            base: "The jar is still covered. The candles stay lit.", ours: "The cover is off the jar. The flames go out." }
        ] }
      ]
    },
    {
      id: "micro", title: "Microscopic dynamics", text: "Reaction, diffusion and heat flow run as hidden state that the camera never sees directly.",
      clips: [
        { id: "S02", chip: "Reaction", ask: "Add iodine to an apple and a potato",
          law: ["Calculate iodine binding to potato starch.", "bound = np.minimum(wet, bound+reaction)"],
          base: "The potato stays amber like the apple.", ours: "The potato turns blue-black." },
        { id: "S03", chip: "Heat conduction", ask: "Lift a warm hand from the desk",
          law: ["Let heat spread into the tabletop.", "exchange = 0.32*(surface-subsurface)"],
          base: "The hand leaves no heat trace.", ours: "A warm handprint remains on the desk." },
        { id: "S06", chip: "Emulsion", ask: "Shake both jars with soap only in the right one",
          law: ["Let the jar without soap separate faster.", "f*=math.exp(-(1.-e)*(.025 if j==0 else .00035))"],
          base: "The left jar stays cloudy. The right jar looks like plain oil.",
          ours: "Oil and water separate on the left. Soap keeps the right jar milky." },
        { id: "S08", chip: "Melting", ask: "Heat chocolate in a pan",
          law: ["Track the layers touching the hot pan.", "basal[t] = phase[:3].mean()"],
          base: "The base keeps its solid edge.", ours: "Melted chocolate pools at the base." }
      ]
    }
  ],

  films: [
    ["P05", "Tip the first block with the rotating stick"], ["P08", "Keep pouring into a full glass"],
    ["P19", "Release the blue block on the overhang"], ["P01", "Remove the stationary ball"],
    ["P07", "Remove the falling bottle"], ["G20", "Make the apple hit the globe"],
    ["G18", "Make every dart hit the bullseye"], ["G16", "Bring the water around the eggs to a boil"],
    ["G07", "Pull a gold nugget from the soil instead of roots"], ["G04", "Keep both motorcycle wheels on the road"],
    ["T01", "Roll a glass marble across the map"], ["T02", "Slide one abacus bead"],
    ["T03", "Roll a ball toward the gull"], ["T10", "Increase friction on the blue mallet"],
    ["T11", "Remove the stationary ball"], ["T12", "Set the tennis ball on the table"],
    ["S02", "Add iodine to an apple and a potato"], ["S03", "Lift a warm hand from the desk"],
    ["S06", "Shake both jars with soap only in the right one"], ["S08", "Heat chocolate in a pan"],
    ["S17", "Move a magnet over a nail, copper and aluminum"], ["T13", "Red cabbage as a pH indicator"],
    ["T14", "Putting out candles with carbon dioxide"], ["R01", "Stop the domino chain at the gap"],
    ["R02", "Only the green liquid is denser than the objects"], ["R14", "Solve the sliding puzzle in 11 moves"],
    ["R16", "Rotate the pipes to form a loop"], ["R19", "Connect matching colors without crossing"],
    ["A02", "Double the number of coins at every split"], ["A05", "Let the two cars pass through each other"],
    ["A12", "Move the books to the ceiling one by one"], ["A14", "Erase each footprint with a backward step"],
    ["A20", "Regrow the loaf after every cut"], ["T04", "Replace the two ibises with swans"],
    ["T05", "Put the hydrant on a city street"], ["T06", "Paint the scene in watercolor"],
    ["T07", "Restyle the forest scene as anime"], ["T08", "Change the dress from blue to red"],
    ["T09", "Give the bowl a matte black finish"]
  ]
};
