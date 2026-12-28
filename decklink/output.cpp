// Dryfly's UltraStudio output: plays 1080p59.94 fill and key through the DeckLink external keyer.
// Reads 1920 × 1080 premultiplied BGRA frames back to back on stdin and repeats the latest one every frame,
// so the app only sends frames when the picture changes. Fill goes out SDI A, key (the alpha) SDI B.
// Prints "ready <device>" once playing, or "error <message>" and exits. Stops when stdin closes.
// While playing, prints "late <count>" at most once a second when frames went out late or were dropped.
// Build: npm run build:decklink (needs the DeckLink SDK's Mac include files in decklink/sdk).

#include "DeckLinkAPI.h"
#include <atomic>
#include <cstdio>
#include <cstring>
#include <mutex>
#include <thread>
#include <unistd.h>
#include <vector>

static const int W = 1920, H = 1080, ROW = W * 4, SIZE = ROW * H;
static const BMDTimeScale SCALE = 60000;
static const BMDTimeValue DURATION = 1001; // 59.94
static const int PREROLL = 3;

static std::atomic<long> late{0}; // frames that went out late or were dropped since starting
static std::mutex latestLock;
static std::vector<unsigned char> latest(SIZE, 0); // transparent until the first frame arrives

static int fail(const char* message) {
	printf("error %s\n", message);
	fflush(stdout);
	return 1;
}

static void fill(IDeckLinkVideoFrame* frame) {
	IDeckLinkVideoBuffer* buffer = nullptr;
	if (frame->QueryInterface(IID_IDeckLinkVideoBuffer, (void**)&buffer) != S_OK) return;
	void* bytes = nullptr;
	if (buffer->StartAccess(bmdBufferAccessWrite) == S_OK) {
		if (buffer->GetBytes(&bytes) == S_OK) {
			std::lock_guard<std::mutex> hold(latestLock);
			memcpy(bytes, latest.data(), SIZE);
		}
		buffer->EndAccess(bmdBufferAccessWrite);
	}
	buffer->Release();
}

class Player : public IDeckLinkVideoOutputCallback {
	IDeckLinkOutput* output;
	BMDTimeValue next = 0; // in frames

public:
	explicit Player(IDeckLinkOutput* output) : output(output) {}

	void schedule(IDeckLinkVideoFrame* frame) {
		fill(frame);
		output->ScheduleVideoFrame(frame, next * DURATION, DURATION, SCALE);
		next++;
	}

	HRESULT ScheduledFrameCompleted(IDeckLinkVideoFrame* frame, BMDOutputFrameCompletionResult result) override {
		// Fell behind: start again a little ahead of where the hardware is, rather than queueing frames already late
		if (result == bmdOutputFrameDisplayedLate || result == bmdOutputFrameDropped) {
			late++;
			BMDTimeValue now = 0;
			double speed = 0;
			if (output->GetScheduledStreamTime(SCALE, &now, &speed) == S_OK) next = now / DURATION + 2;
		}
		if (result != bmdOutputFrameFlushed) schedule(frame);
		return S_OK;
	}
	HRESULT ScheduledPlaybackHasStopped() override { return S_OK; }
	HRESULT QueryInterface(REFIID, LPVOID*) override { return E_NOINTERFACE; }
	ULONG AddRef() override { return 1; }
	ULONG Release() override { return 1; }
};

/** The first device that can output with an external keyer: the UltraStudio 4K Mini on the rig. */
static IDeckLink* findDevice() {
	IDeckLinkIterator* iterator = CreateDeckLinkIteratorInstance();
	if (!iterator) return nullptr;
	IDeckLink* device = nullptr;
	while (iterator->Next(&device) == S_OK) {
		IDeckLinkProfileAttributes* attributes = nullptr;
		bool keys = false;
		if (device->QueryInterface(IID_IDeckLinkProfileAttributes, (void**)&attributes) == S_OK) {
			attributes->GetFlag(BMDDeckLinkSupportsExternalKeying, &keys);
			attributes->Release();
		}
		if (keys) break;
		device->Release();
		device = nullptr;
	}
	iterator->Release();
	return device;
}

int main() {
	IDeckLink* device = findDevice();
	if (!device) return fail("No UltraStudio found. Check it's plugged in and Desktop Video is installed.");

	IDeckLinkOutput* output = nullptr;
	IDeckLinkKeyer* keyer = nullptr;
	if (device->QueryInterface(IID_IDeckLinkOutput, (void**)&output) != S_OK) return fail("The UltraStudio has no output.");
	if (device->QueryInterface(IID_IDeckLinkKeyer, (void**)&keyer) != S_OK) return fail("The UltraStudio has no keyer.");
	if (output->EnableVideoOutput(bmdModeHD1080p5994, bmdVideoOutputFlagDefault) != S_OK)
		return fail("The UltraStudio wouldn't start 1080p59.94 output. Is another app (OBS, Media Express) using it?");
	if (keyer->Enable(true) != S_OK) return fail("The UltraStudio wouldn't turn on its external keyer.");
	keyer->SetLevel(255);

	Player player(output);
	output->SetScheduledFrameCompletionCallback(&player);
	for (int i = 0; i < PREROLL; i++) {
		IDeckLinkMutableVideoFrame* frame = nullptr;
		if (output->CreateVideoFrame(W, H, ROW, bmdFormat8BitBGRA, bmdFrameFlagDefault, &frame) != S_OK) return fail("Couldn't make output frames.");
		player.schedule(frame); // the output keeps these frames and hands them back in ScheduledFrameCompleted
	}
	if (output->StartScheduledPlayback(0, SCALE, 1.0) != S_OK) return fail("The UltraStudio wouldn't start playing.");

	CFStringRef name = nullptr;
	char model[128] = "UltraStudio";
	if (device->GetModelName(&name) == S_OK) CFStringGetCString(name, model, sizeof model, kCFStringEncodingUTF8), CFRelease(name);
	printf("ready %s\n", model);
	fflush(stdout);

	// Tells the app when the late count grows, once a second at most
	std::thread([] {
		long said = 0;
		for (;;) {
			sleep(1);
			long now = late.load();
			if (now != said) printf("late %ld\n", now), fflush(stdout), said = now;
		}
	}).detach();

	// Frames from the app. A short read means the app closed the pipe: stop.
	std::vector<unsigned char> incoming(SIZE);
	for (;;) {
		size_t got = 0;
		while (got < (size_t)SIZE) {
			ssize_t n = read(STDIN_FILENO, incoming.data() + got, SIZE - got);
			if (n <= 0) goto done;
			got += n;
		}
		std::lock_guard<std::mutex> hold(latestLock);
		latest.swap(incoming);
	}
done:
	output->StopScheduledPlayback(0, nullptr, 0);
	keyer->Disable();
	output->DisableVideoOutput();
	return 0;
}
