// Seeds (or resets) the shared demo account used by the frontend "1-Click Demo User Sign-In" button.
// Usage: DEMO_USER_EMAIL=... DEMO_USER_PASSWORD=... MONGO_URI=... node scripts/seed-demo-user.js
const path = require("path");
const dotenv = require("dotenv");
const mongoose = require("mongoose");

dotenv.config({ path: path.resolve(__dirname, "..", ".env") });

const User = require("../src/models/User");

async function main() {
  const { MONGO_URI, DEMO_USER_EMAIL, DEMO_USER_PASSWORD } = process.env;
  const name = process.env.DEMO_USER_NAME || "Demo User";

  if (!MONGO_URI || !DEMO_USER_EMAIL || !DEMO_USER_PASSWORD) {
    console.error("MONGO_URI, DEMO_USER_EMAIL and DEMO_USER_PASSWORD must be set.");
    process.exit(1);
  }
  if (DEMO_USER_PASSWORD.length < 8) {
    console.error("DEMO_USER_PASSWORD must be at least 8 characters.");
    process.exit(1);
  }

  await mongoose.connect(MONGO_URI);
  try {
    const email = DEMO_USER_EMAIL.trim().toLowerCase();
    let user = await User.findOne({ email });
    if (user) {
      user.name = name;
      user.password = DEMO_USER_PASSWORD; // re-hashed by the pre-save hook
      user.role = "user";
    } else {
      user = new User({ name, email, password: DEMO_USER_PASSWORD, role: "user" });
    }
    await user.save();
    console.log(`Demo user ready: ${email}`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error("Failed to seed demo user:", err.message);
  process.exit(1);
});
