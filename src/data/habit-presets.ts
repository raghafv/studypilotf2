/** Curated habit presets students can add in one tap. No calorie/weight/appearance habits. */

export type TrackingType = "complete" | "count" | "duration" | "amount" | "maximum";
export type HabitMode = "build" | "break";
export type Frequency = "daily" | "weekly" | "custom";

export interface HabitPreset {
  name: string;
  description: string;
  icon: string;
  category: string;
  mode: HabitMode;
  tracking_type: TrackingType;
  target: number;
  unit: string;
  frequency: Frequency;
  break_mode?: "avoid" | "maximum" | "count";
}

export const BUILD_PRESETS: HabitPreset[] = [
  { name: "Drink water", description: "Stay hydrated through the day.", icon: "💧", category: "Health", mode: "build", tracking_type: "amount", target: 8, unit: "glasses", frequency: "daily" },
  { name: "Walk", description: "Get your legs moving.", icon: "🚶", category: "Health", mode: "build", tracking_type: "duration", target: 20, unit: "min", frequency: "daily" },
  { name: "Exercise", description: "Move your body, any way you like.", icon: "🏋️", category: "Health", mode: "build", tracking_type: "duration", target: 30, unit: "min", frequency: "daily" },
  { name: "Stretch", description: "Loosen up your body.", icon: "🤸", category: "Health", mode: "build", tracking_type: "duration", target: 10, unit: "min", frequency: "daily" },
  { name: "Sleep on time", description: "Wind down and sleep at a consistent time.", icon: "😴", category: "Health", mode: "build", tracking_type: "complete", target: 1, unit: "", frequency: "daily" },
  { name: "Wake up on time", description: "Start the day when you planned to.", icon: "⏰", category: "Health", mode: "build", tracking_type: "complete", target: 1, unit: "", frequency: "daily" },
  { name: "Get sunlight", description: "Step outside and get some light.", icon: "☀️", category: "Health", mode: "build", tracking_type: "duration", target: 10, unit: "min", frequency: "daily" },
  { name: "Take breaks", description: "Rest between study blocks.", icon: "🧘‍♂️", category: "Health", mode: "build", tracking_type: "count", target: 3, unit: "breaks", frequency: "daily" },
  { name: "Study", description: "Put in focused study time.", icon: "📖", category: "Study", mode: "build", tracking_type: "duration", target: 120, unit: "min", frequency: "daily" },
  { name: "Read", description: "Read something worthwhile.", icon: "📚", category: "Study", mode: "build", tracking_type: "duration", target: 20, unit: "min", frequency: "daily" },
  { name: "Review notes", description: "Revisit what you learned.", icon: "📝", category: "Study", mode: "build", tracking_type: "duration", target: 15, unit: "min", frequency: "daily" },
  { name: "Practice questions", description: "Solve problems to build fluency.", icon: "✏️", category: "Study", mode: "build", tracking_type: "count", target: 10, unit: "questions", frequency: "daily" },
  { name: "Homework", description: "Finish assigned work.", icon: "🏠", category: "Study", mode: "build", tracking_type: "complete", target: 1, unit: "", frequency: "daily" },
  { name: "Project work", description: "Chip away at a bigger project.", icon: "🛠️", category: "Study", mode: "build", tracking_type: "duration", target: 30, unit: "min", frequency: "daily" },
  { name: "Learn something new", description: "Pick up a new fact or skill.", icon: "💡", category: "Study", mode: "build", tracking_type: "complete", target: 1, unit: "", frequency: "daily" },
  { name: "Plan tomorrow", description: "Set intentions for the next day.", icon: "🗓️", category: "Productivity", mode: "build", tracking_type: "complete", target: 1, unit: "", frequency: "daily" },
  { name: "Organize workspace", description: "Tidy up before you start.", icon: "🧹", category: "Productivity", mode: "build", tracking_type: "complete", target: 1, unit: "", frequency: "daily" },
  { name: "Deep work", description: "One uninterrupted focus block.", icon: "🎯", category: "Productivity", mode: "build", tracking_type: "duration", target: 45, unit: "min", frequency: "daily" },
  { name: "Focus session", description: "A dedicated distraction-free session.", icon: "🔍", category: "Productivity", mode: "build", tracking_type: "duration", target: 25, unit: "min", frequency: "daily" },
  { name: "Journal", description: "Write down your thoughts.", icon: "📓", category: "Mind", mode: "build", tracking_type: "complete", target: 1, unit: "", frequency: "daily" },
  { name: "Meditate", description: "Sit quietly and breathe.", icon: "🧘", category: "Mind", mode: "build", tracking_type: "duration", target: 10, unit: "min", frequency: "daily" },
  { name: "Gratitude", description: "Note something you're grateful for.", icon: "🙏", category: "Mind", mode: "build", tracking_type: "complete", target: 1, unit: "", frequency: "daily" },
  { name: "Spend time offline", description: "Unplug for a while.", icon: "📵", category: "Mind", mode: "build", tracking_type: "duration", target: 30, unit: "min", frequency: "daily" },
  { name: "Talk to family", description: "Check in with the people at home.", icon: "👨‍👩‍👧", category: "Relationships", mode: "build", tracking_type: "complete", target: 1, unit: "", frequency: "daily" },
  { name: "Call a friend", description: "Stay connected.", icon: "📞", category: "Relationships", mode: "build", tracking_type: "complete", target: 1, unit: "", frequency: "weekly" },
  { name: "Hobby", description: "Do something just for fun.", icon: "🎨", category: "Leisure", mode: "build", tracking_type: "duration", target: 30, unit: "min", frequency: "daily" },
  { name: "Music practice", description: "Practice your instrument.", icon: "🎵", category: "Leisure", mode: "build", tracking_type: "duration", target: 20, unit: "min", frequency: "daily" },
  { name: "Drawing", description: "Sketch or doodle.", icon: "🖊️", category: "Leisure", mode: "build", tracking_type: "duration", target: 15, unit: "min", frequency: "daily" },
  { name: "Go outside", description: "Spend a little time outdoors.", icon: "🌳", category: "Health", mode: "build", tracking_type: "complete", target: 1, unit: "", frequency: "daily" },
];

export const BREAK_PRESETS: HabitPreset[] = [
  { name: "Excessive social media", description: "Keep social media in check.", icon: "📱", category: "Screen time", mode: "break", break_mode: "maximum", tracking_type: "maximum", target: 30, unit: "min", frequency: "daily" },
  { name: "Excessive gaming", description: "Keep gaming time reasonable.", icon: "🎮", category: "Screen time", mode: "break", break_mode: "maximum", tracking_type: "maximum", target: 45, unit: "min", frequency: "daily" },
  { name: "Doomscrolling", description: "Notice and cut down mindless scrolling.", icon: "🌀", category: "Screen time", mode: "break", break_mode: "avoid", tracking_type: "complete", target: 1, unit: "", frequency: "daily" },
  { name: "Excessive YouTube", description: "Watch with intention, not by default.", icon: "📺", category: "Screen time", mode: "break", break_mode: "maximum", tracking_type: "maximum", target: 30, unit: "min", frequency: "daily" },
  { name: "Excessive phone use", description: "Cut down overall screen time.", icon: "📴", category: "Screen time", mode: "break", break_mode: "maximum", tracking_type: "maximum", target: 90, unit: "min", frequency: "daily" },
  { name: "Phone during study", description: "Keep the phone away while studying.", icon: "🚫", category: "Screen time", mode: "break", break_mode: "avoid", tracking_type: "complete", target: 1, unit: "", frequency: "daily" },
  { name: "Phone in bed", description: "Keep the phone out of bed.", icon: "🛏️", category: "Screen time", mode: "break", break_mode: "avoid", tracking_type: "complete", target: 1, unit: "", frequency: "daily" },
  { name: "Checking phone repeatedly", description: "Notice compulsive checking.", icon: "🔁", category: "Screen time", mode: "break", break_mode: "count", tracking_type: "count", target: 5, unit: "times", frequency: "daily" },
  { name: "Procrastination", description: "Notice putting things off.", icon: "🐌", category: "Focus", mode: "break", break_mode: "avoid", tracking_type: "complete", target: 1, unit: "", frequency: "daily" },
  { name: "Putting off homework", description: "Start homework earlier.", icon: "📚", category: "Focus", mode: "break", break_mode: "avoid", tracking_type: "complete", target: 1, unit: "", frequency: "daily" },
  { name: "Starting tasks too late", description: "Begin tasks with more buffer time.", icon: "⏳", category: "Focus", mode: "break", break_mode: "avoid", tracking_type: "complete", target: 1, unit: "", frequency: "daily" },
  { name: "Multitasking", description: "Do one thing at a time.", icon: "🔀", category: "Focus", mode: "break", break_mode: "avoid", tracking_type: "complete", target: 1, unit: "", frequency: "daily" },
  { name: "Task switching", description: "Reduce jumping between tasks.", icon: "🔃", category: "Focus", mode: "break", break_mode: "count", tracking_type: "count", target: 5, unit: "switches", frequency: "daily" },
  { name: "Skipping planned study", description: "Stick to the study plan.", icon: "📅", category: "Focus", mode: "break", break_mode: "avoid", tracking_type: "complete", target: 1, unit: "", frequency: "daily" },
  { name: "Leaving tasks unfinished", description: "Follow tasks through to the end.", icon: "🧩", category: "Focus", mode: "break", break_mode: "avoid", tracking_type: "complete", target: 1, unit: "", frequency: "daily" },
  { name: "Staying up unnecessarily late", description: "Notice late nights that don't help.", icon: "🌙", category: "Health", mode: "break", break_mode: "avoid", tracking_type: "complete", target: 1, unit: "", frequency: "daily" },
  { name: "Sitting too long", description: "Break up long sitting sessions.", icon: "🪑", category: "Health", mode: "break", break_mode: "maximum", tracking_type: "maximum", target: 120, unit: "min", frequency: "daily" },
  { name: "Overthinking", description: "Notice spirals of overthinking.", icon: "💭", category: "Mind", mode: "break", break_mode: "avoid", tracking_type: "complete", target: 1, unit: "", frequency: "daily" },
  { name: "Comparing yourself to others", description: "Notice unhelpful comparisons.", icon: "⚖️", category: "Mind", mode: "break", break_mode: "avoid", tracking_type: "complete", target: 1, unit: "", frequency: "daily" },
  { name: "Negative self-talk", description: "Catch and soften harsh self-talk.", icon: "🗯️", category: "Mind", mode: "break", break_mode: "avoid", tracking_type: "complete", target: 1, unit: "", frequency: "daily" },
  { name: "Avoiding difficult tasks", description: "Face the hard task instead of dodging it.", icon: "🙈", category: "Focus", mode: "break", break_mode: "avoid", tracking_type: "complete", target: 1, unit: "", frequency: "daily" },
  { name: "Impulsive purchases", description: "Pause before buying on impulse.", icon: "🛍️", category: "Money", mode: "break", break_mode: "count", tracking_type: "count", target: 0, unit: "purchases", frequency: "daily" },
];

export const HABIT_PRESETS: HabitPreset[] = [...BUILD_PRESETS, ...BREAK_PRESETS];
