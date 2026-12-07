CREATE DATABASE IF NOT EXISTS solar_management
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE solar_management;

CREATE TABLE IF NOT EXISTS plants (
  plant_id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  location VARCHAR(180) NOT NULL,
  capacity_mw FLOAT NULL,
  commissioning_date DATE NULL,
  inverter_count INT NULL,
  panel_count INT NULL,
  tilt_angle FLOAT NULL,
  azimuth_angle FLOAT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Active',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS generation_records (
  record_id BIGINT AUTO_INCREMENT PRIMARY KEY,
  plant_id INT NOT NULL,
  timestamp DATETIME NOT NULL,
  ac_power FLOAT NULL,
  dc_power FLOAT NULL,
  daily_yield FLOAT NULL,
  total_yield FLOAT NULL,
  ambient_temperature FLOAT NULL,
  module_temperature FLOAT NULL,
  irradiation FLOAT NULL,
  inverter_count INT NULL,
  CONSTRAINT fk_generation_plant FOREIGN KEY (plant_id) REFERENCES plants(plant_id),
  CONSTRAINT uq_plant_generation_timestamp UNIQUE (plant_id, timestamp),
  INDEX idx_generation_plant (plant_id),
  INDEX idx_generation_timestamp (timestamp)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS forecast_records (
  forecast_id BIGINT AUTO_INCREMENT PRIMARY KEY,
  plant_id INT NOT NULL,
  input_timestamp DATETIME NOT NULL,
  forecast_timestamp DATETIME NOT NULL,
  predicted_ac_power FLOAT NOT NULL,
  model_name VARCHAR(100) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_forecast_plant FOREIGN KEY (plant_id) REFERENCES plants(plant_id),
  INDEX idx_forecast_plant (plant_id)
) ENGINE=InnoDB;
