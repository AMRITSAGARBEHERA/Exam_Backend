const multer = require("multer");

const storage = multer.diskStorage({
  filename: (req, file, cb) => {
    cb(null, `questions_${Date.now()}.csv`);
  },
});

const csvFilter = (req, file, cb) => {
  if (file.mimetype === "text/csv") cb(null, true);
  else cb(new Error("Only CSV files allowed"), false);
};

module.exports = multer({
  storage,
  fileFilter: csvFilter,
}).single("file");
