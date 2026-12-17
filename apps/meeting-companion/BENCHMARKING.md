# Leetim transcription benchmark

Leetim does not declare one engine universally better. Benchmark the engines on
the same recordings before changing the default.

## Test set

Use consented recordings covering:

1. Clean Nigerian English
2. Phone or WhatsApp call audio
3. Background noise
4. Overlapping speakers
5. Nigerian names, places and organisations
6. English mixed with Nigerian Pidgin or another local language
7. A meeting of at least 30 minutes

Keep a manually corrected reference transcript beside every recording. Do not
commit private recordings or participant data to the repository.

## Procedure

1. Select **Parakeet** in Settings and re-transcribe the meeting.
2. Export the transcript and preserve its metadata.
3. Select **Whisper** and re-transcribe the same meeting.
4. Compare each output against the manually corrected reference.
5. Record processing time, confidence, memory pressure and any failure.

## Measures

- Word error rate
- Proper-name error rate
- Missing-speech rate
- Hallucinated/repeated text
- Timestamp drift
- Speaker/track attribution errors
- Processing seconds divided by audio seconds
- Peak memory

Publish aggregate results and anonymised examples only. The release README must
state the recording environment, Mac model, model versions and sample count so
contributors can reproduce the comparison.
