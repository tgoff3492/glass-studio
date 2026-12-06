import { Image } from 'expo-image';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui';
import { photoUri } from '@/lib/photoUri';
import { space, type } from '@/theme/theme';

/** A photo filling the screen. On iPhone and iPad she can pinch to zoom, to read a pattern's lines. */
export function PhotoViewer({ uri, caption, onClose, actions }: { uri: string | null; caption?: string; onClose: () => void; actions?: React.ReactNode }) {
  return (
    <Modal visible={uri !== null} animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={styles.viewer}>
        {uri && (
          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.zoom}
            maximumZoomScale={4}
            minimumZoomScale={1}
            centerContent
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
          >
            <Image source={{ uri: photoUri(uri) }} style={styles.image} contentFit="contain" accessibilityLabel={caption ?? 'Photo'} />
          </ScrollView>
        )}
        {caption && <Text style={styles.caption}>{caption}</Text>}
        <View style={styles.buttons}>
          <Button label="Close" variant="secondary" onPress={onClose} style={styles.flexButton} />
          {actions}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  viewer: { flex: 1, padding: space.md, gap: space.md, backgroundColor: '#000' },
  zoom: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  image: { width: '100%', height: '100%', minHeight: 300 },
  caption: { color: '#FFFFFF', fontSize: type.label, textAlign: 'center' },
  buttons: { flexDirection: 'row', gap: space.sm },
  flexButton: { flexGrow: 1, paddingHorizontal: space.md },
});
