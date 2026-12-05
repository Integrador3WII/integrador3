
const React = require('react');
const { View } = require('react-native');

const icons = {};

module.exports = new Proxy(icons, {
  get(target, property) {
    if (property === '__esModule') {
      return true;
    }

    if (property === 'default') {
      return undefined;
    }

    if (typeof property !== 'string') {
      return undefined;
    }

    if (!Object.prototype.hasOwnProperty.call(
      target,
      property
    )) {
      const MockIcon = React.forwardRef(
        (props, ref) => {
          return React.createElement(View, {
            ref,
            testID: props.testID || `icon-${property}`,
            accessibilityLabel: props.accessibilityLabel,
          });
        }
      );

      MockIcon.displayName = `Mock${property}`;

      target[property] = MockIcon;
    }

    return target[property];
  },
});
