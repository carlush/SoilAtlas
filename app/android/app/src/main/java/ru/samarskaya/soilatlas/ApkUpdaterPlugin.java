package ru.samarskaya.soilatlas;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

@CapacitorPlugin(name = "ApkUpdater")
public class ApkUpdaterPlugin extends Plugin {

    private static final int MAX_REDIRECT_HOPS = 8;
    private static final int CONNECT_TIMEOUT_MS = 15000;
    private static final int READ_TIMEOUT_MS = 30000;
    private static final int BUFFER_SIZE = 16384;

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        final String rawUrl = call.getString("url");
        if (rawUrl == null || (!rawUrl.startsWith("https://") && !rawUrl.startsWith("http://"))) {
            call.reject("Некорректный URL обновления APK.");
            return;
        }

        final Context context = getContext();
        if (context == null) {
            call.reject("Контекст Android недоступен.");
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (!context.getPackageManager().canRequestPackageInstalls()) {
                Intent permIntent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + context.getPackageName())
                );
                permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(permIntent);

                JSObject result = new JSObject();
                result.put("started", false);
                result.put("needsPermission", true);
                call.resolve(result);
                return;
            }
        }

        final String safeFileName = sanitizeApkFileName(call.getString("fileName"));

        new Thread(() -> {
            HttpURLConnection conn = null;
            File tempFile = null;
            try {
                File updatesDir = new File(context.getCacheDir(), "updates");
                if (!updatesDir.exists() && !updatesDir.mkdirs()) {
                    throw new IOException("Не удалось создать каталог кеша updates/.");
                }
                cleanOldApks(updatesDir);

                File targetFile = new File(updatesDir, safeFileName);
                tempFile = new File(updatesDir, safeFileName + ".part");
                if (tempFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    tempFile.delete();
                }

                conn = openConnectionWithRedirects(rawUrl, MAX_REDIRECT_HOPS);
                int status = conn.getResponseCode();
                if (status < 200 || status >= 300) {
                    throw new IOException("Сервер загрузки вернул HTTP " + status);
                }

                long totalBytes = parseContentLength(conn);
                emitProgress(0, 0L, totalBytes);

                long downloadedBytes = 0L;
                int lastPercent = -1;
                long lastEmitTime = System.currentTimeMillis();

                try (
                    InputStream input = new BufferedInputStream(conn.getInputStream());
                    FileOutputStream output = new FileOutputStream(tempFile)
                ) {
                    byte[] buffer = new byte[BUFFER_SIZE];
                    int read;
                    while ((read = input.read(buffer)) != -1) {
                        output.write(buffer, 0, read);
                        downloadedBytes += read;

                        int percent = totalBytes > 0
                            ? (int) Math.min(99L, (downloadedBytes * 100L) / totalBytes)
                            : 0;
                        long now = System.currentTimeMillis();
                        if (percent >= lastPercent + 2 || (now - lastEmitTime) >= 250L) {
                            lastPercent = percent;
                            lastEmitTime = now;
                            emitProgress(percent, downloadedBytes, totalBytes);
                        }
                    }
                    output.flush();
                }

                if (tempFile.length() <= 0L) {
                    throw new IOException("Загруженный APK-файл пуст.");
                }
                if (targetFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    targetFile.delete();
                }
                if (!tempFile.renameTo(targetFile)) {
                    throw new IOException("Не удалось сохранить итоговый APK-файл.");
                }

                emitProgress(100, downloadedBytes, totalBytes > 0 ? totalBytes : downloadedBytes);

                final Uri apkUri = FileProvider.getUriForFile(
                    context,
                    context.getPackageName() + ".fileprovider",
                    targetFile
                );

                final Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                final Activity activity = getActivity();
                if (activity != null && !activity.isFinishing()) {
                    activity.runOnUiThread(() -> {
                        try {
                            context.startActivity(installIntent);
                            JSObject ok = new JSObject();
                            ok.put("started", true);
                            ok.put("needsPermission", false);
                            call.resolve(ok);
                        } catch (Exception launchErr) {
                            call.reject("Не удалось открыть установщик APK: " + launchErr.getMessage());
                        }
                    });
                } else {
                    context.startActivity(installIntent);
                    JSObject ok = new JSObject();
                    ok.put("started", true);
                    ok.put("needsPermission", false);
                    call.resolve(ok);
                }
            } catch (Exception err) {
                if (tempFile != null && tempFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    tempFile.delete();
                }
                call.reject("Ошибка загрузки APK: " + err.getMessage());
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        }).start();
    }

    private void emitProgress(int percent, long downloadedBytes, long totalBytes) {
        JSObject data = new JSObject();
        data.put("percent", percent);
        data.put("downloadedMb", roundToOneDecimalMb(downloadedBytes));
        data.put("totalMb", roundToOneDecimalMb(totalBytes > 0 ? totalBytes : downloadedBytes));
        notifyListeners("downloadProgress", data);
    }

    private static double roundToOneDecimalMb(long bytes) {
        if (bytes <= 0L) return 0.0;
        double mb = bytes / (1024.0 * 1024.0);
        return Math.round(mb * 10.0) / 10.0;
    }

    private static long parseContentLength(HttpURLConnection conn) {
        String header = conn.getHeaderField("Content-Length");
        if (header != null) {
            try {
                long parsed = Long.parseLong(header.trim());
                if (parsed > 0L) return parsed;
            } catch (NumberFormatException ignored) {
                // Fallback below
            }
        }
        int len = conn.getContentLength();
        return len > 0 ? len : -1L;
    }

    private static HttpURLConnection openConnectionWithRedirects(String initialUrl, int maxHops)
        throws IOException {
        String currentUrl = initialUrl;
        for (int hop = 0; hop <= maxHops; hop++) {
            HttpURLConnection conn = (HttpURLConnection) new URL(currentUrl).openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
            conn.setReadTimeout(READ_TIMEOUT_MS);
            conn.setRequestProperty("User-Agent", "SoilAtlas-Android-Updater");
            conn.connect();

            int code = conn.getResponseCode();
            if (
                code == HttpURLConnection.HTTP_MOVED_PERM ||
                code == HttpURLConnection.HTTP_MOVED_TEMP ||
                code == HttpURLConnection.HTTP_SEE_OTHER ||
                code == 307 ||
                code == 308
            ) {
                String location = conn.getHeaderField("Location");
                conn.disconnect();
                if (location == null || location.trim().isEmpty()) {
                    throw new IOException("Пустой заголовок перенаправления Location (HTTP " + code + ")");
                }
                currentUrl = new URL(new URL(currentUrl), location).toString();
                continue;
            }
            return conn;
        }
        throw new IOException("Слишком много перенаправлений при загрузке APK.");
    }

    private static void cleanOldApks(File dir) {
        File[] files = dir.listFiles();
        if (files == null) return;
        for (File file : files) {
            if (file.isFile() && (file.getName().endsWith(".apk") || file.getName().endsWith(".part"))) {
                //noinspection ResultOfMethodCallIgnored
                file.delete();
            }
        }
    }

    private static String sanitizeApkFileName(String rawName) {
        if (rawName == null || rawName.trim().isEmpty()) {
            return "SoilAtlas-update.apk";
        }
        String cleaned = rawName.replaceAll("[^A-Za-z0-9._-]", "_");
        if (!cleaned.toLowerCase().endsWith(".apk")) {
            cleaned = cleaned + ".apk";
        }
        return cleaned;
    }
}
