import { HStack, VStack, Text, Image, RoundedRectangle } from "@expo/ui/swift-ui";
import { accessibilityLabel, font, foregroundStyle, frame, opacity, resizable, widgetURL } from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";
import type { MySweetWidgetProps } from "../lib/mySweetWidget";

const MySweetProgress = (props: MySweetWidgetProps, environment: WidgetEnvironment) => {
  'widget';
  const compact = environment.widgetFamily !== 'systemSmall';
  const circular = environment.widgetFamily === 'accessoryCircular';
  const ready = props.ready && environment.date.getTime() < props.validUntil;
  const total = ready ? props.total : 0;
  const completed = ready ? props.completed : 0;
  const columns = Math.sqrt(ready ? props.grid : 1);
  const size = compact ? (circular ? 20 : 30) : 34;
  const gap = compact ? 1.5 : 2.5;
  const tile = (size - gap * (columns - 1)) / columns;
  const ink = environment.colorScheme === 'light' && !compact ? '#202020' : '#FFFFFF';
  const rows = Array.from({length: columns}, (_, row) => row);
  const count = ready ? `${completed}/${total}` : '—/—';
  const house = <VStack spacing={compact ? 1 : 3}>
    <Image uiImage={environment.colorScheme === 'light' && !compact ? props.roofDarkURI : props.roofWhiteURI}
      modifiers={[resizable(), foregroundStyle(ink), opacity(ready && props.roof > 0 ? 0.4 + props.roof * 0.6 : 0.25), frame({width: size * (props.roofWidthRatio ?? 1.5118759772701016), height: size * (props.roofHeightRatio ?? 0.70171875)})]} />
    <VStack spacing={gap}>{rows.map(row => <HStack key={row} spacing={gap}>
      {rows.map(column => <RoundedRectangle key={column} cornerRadius={compact ? 1 : 3}
        modifiers={[frame({width: tile, height: tile}), foregroundStyle(ink), opacity(ready && row * columns + column < props.filled ? 1 : 0.18)]} />)}
    </HStack>)}</VStack>
  </VStack>;
  return <VStack spacing={compact ? 2 : 5} modifiers={[
    widgetURL('sweetmate:///?widget=my-sweet'),
    accessibilityLabel(ready ? `My Sweet. ${completed} of ${total} items completed today. Open My Sweet.` : 'Open My Sweet to update your progress.'),
  ]}>
    {compact && !circular ? <HStack spacing={9}>{house}<VStack alignment="leading" spacing={2}>
      <Text modifiers={[font({size: 12, weight: 'semibold'})]}>My Sweet</Text>
      <Text modifiers={[font({size: 18, weight: 'bold'})]}>{count}</Text>
    </VStack></HStack> : <VStack spacing={circular ? 1 : 3}>
      {!circular && <Text modifiers={[font({size: 12, weight: 'semibold'}), foregroundStyle(ink)]}>My Sweet</Text>}
      {house}
      <Text modifiers={[font({size: circular ? 12 : 20, weight: 'bold'}), foregroundStyle(ink)]}>{count}</Text>
      {!compact && <Text modifiers={[font({size: 11}), foregroundStyle(ink)]}>{ready ? 'completed today' : 'Open to update'}</Text>}
    </VStack>}
  </VStack>;
};

export default createWidget('MySweetProgress', MySweetProgress);
