# frozen_string_literal: true

# Reads the first rows of each CSV-only dataset at build time and exposes
# them as site.data["csv_samples"][dataset_id] = { "headers", "rows" }, so
# dataset pages can show a static sample without fetching the whole file.
require "csv"

module CelestialData
  class CsvSamples < Jekyll::Generator
    SAMPLE_ROWS = 10

    def generate(site)
      samples = {}
      Array(site.data["datasets"]).each do |dataset|
        next if dataset["geometry"]

        file = Array(dataset["distributions"]).find { |d| d["filename"].end_with?(".csv") }
        next unless file

        path = File.join(site.source, "data", file["filename"])
        next unless File.exist?(path)

        rows = []
        headers = nil
        CSV.foreach(path, encoding: "bom|utf-8") do |row|
          if headers.nil?
            headers = row
          else
            rows << row
            break if rows.size >= SAMPLE_ROWS
          end
        end
        samples[dataset["id"]] = { "headers" => headers, "rows" => rows }
      end
      site.data["csv_samples"] = samples
    end
  end
end
