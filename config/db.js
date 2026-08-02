const mongoose = require("mongoose");

const connectDB = async () => {
  const mongoUri = process.env.MONGO_URI;

  if (!mongoUri) {
    console.error("XATOLIK: MONGO_URI .env faylida topilmadi! Server to'xtatildi.");
    process.exit(1);
  }

  try {
    await mongoose.connect(mongoUri);

    console.log(`MongoDB Atlas-ga muvaffaqiyatli ulandi: ${mongoose.connection.host}`);
    console.log(`Ma'lumotlar bazasi: ${mongoose.connection.name}`);
  } catch (error) {
    console.error(`MongoDB ulanishida xatolik yuz berdi: ${error.message}`);
    process.exit(1);
  }

  mongoose.connection.on("error", (err) => {
    console.error(`MongoDB ulanish xatoligi (runtime): ${err.message}`);
  });

  mongoose.connection.on("disconnected", () => {
    console.warn("MongoDB bilan ulanish uzildi. Qayta ulanishga harakat qilinmoqda...");
  });

  process.on("SIGINT", async () => {
    await mongoose.connection.close();
    console.log("MongoDB ulanishi dastur to'xtatilgani sababli yopildi.");
    process.exit(0);
  });
};

module.exports = connectDB;
